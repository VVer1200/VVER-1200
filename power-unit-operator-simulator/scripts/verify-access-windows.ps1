<#
.SYNOPSIS
  Скрипт проверки разграничения доступа (Р4, ПЗ № 5 МДК.03.02) под двумя категориями
  пользователей ОС Windows 11: vver_admin (администратор конфигурации) и vver_operator (оператор).

.DESCRIPTION
  Запускать в PowerShell ОТ ИМЕНИ АДМИНИСТРАТОРА после установки пакета в $StandDir.
  Скрипт:
    1. Создаёт временные локальные учётные записи vver_admin и vver_operator (если отсутствуют).
    2. Настраивает минимально необходимые NTFS-права (icacls):
       - $StandDir\app и $StandDir\config\ui.conf: vver_admin = (M), vver_operator = (RX/R) (запись запрещена);
       - $StandDir\operator-private\operator-session.log: vver_operator = (M), vver_admin = нет прав (чтение запрещено).
    3. Показывает ACL (icacls) до проверки.
    4. Выполняет под каждой учётной записью 1 разрешённое и 1 запрещённое действие и печатает итог.
    5. С параметром -Cleanup удаляет временные учётные записи после снятия скриншота.
#>
param(
  [string]$StandDir = "C:\vver-ui-clean-stand",
  [switch]$Cleanup
)

$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Error "Запустите этот скрипт в PowerShell от имени администратора (Run as Administrator)."
  exit 1
}

$adminUser = "vver_admin"
$operUser  = "vver_operator"

function New-EphemeralPassword {
  $bytes = New-Object byte[] 12
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return "Aa1!" + [Convert]::ToBase64String($bytes)
}

$adminPassPlain = New-EphemeralPassword
$operPassPlain  = New-EphemeralPassword

if ($Cleanup) {
  foreach ($u in @($adminUser, $operUser)) {
    if (Get-LocalUser -Name $u -ErrorAction SilentlyContinue) {
      Remove-LocalUser -Name $u
      Write-Host "[CLEANUP] Удалена временная учётная запись: $u"
    }
  }
  exit 0
}

$confFile = Join-Path $StandDir "config\ui.conf"
$serveScript = Join-Path $StandDir "app\runtime\serve-ui.mjs"
$privDir = Join-Path $StandDir "operator-private"
$privLog = Join-Path $privDir "operator-session.log"

if (!(Test-Path $confFile) -or !(Test-Path $serveScript)) {
  Write-Error "Сначала установите пакет в $StandDir (не найдены $confFile или $serveScript)."
  exit 1
}

New-Item -ItemType Directory -Force -Path $privDir | Out-Null
"2026-12-25 operator=vver_operator session=training-01 status=OK" | Set-Content -Encoding UTF8 $privLog

$usersGroup = (Get-LocalGroup -SID "S-1-5-32-545").Name

foreach ($pair in @(@($adminUser, $adminPassPlain, "Администратор конфигурации ВВЭР UI"), @($operUser, $operPassPlain, "Оператор БЩУ ВВЭР UI"))) {
  $u = $pair[0]; $p = ConvertTo-SecureString $pair[1] -AsPlainText -Force; $desc = $pair[2]
  if (!(Get-LocalUser -Name $u -ErrorAction SilentlyContinue)) {
    New-LocalUser -Name $u -Password $p -FullName $u -Description $desc -PasswordNeverExpires | Out-Null
    Add-LocalGroupMember -Group $usersGroup -Member $u -ErrorAction SilentlyContinue
  } else {
    Set-LocalUser -Name $u -Password $p
  }
}

# Настройка минимальных NTFS ACL (используются SID для независимости от языка ОС)
icacls $StandDir /grant "${adminUser}:(OI)(CI)RX" "${operUser}:(OI)(CI)RX" | Out-Null
icacls (Join-Path $StandDir "app") /inheritance:r /grant "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "${adminUser}:(OI)(CI)M" "${operUser}:(OI)(CI)RX" | Out-Null
icacls (Join-Path $StandDir "config") /inheritance:r /grant "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "${adminUser}:(OI)(CI)M" "${operUser}:(OI)(CI)RX" | Out-Null
icacls $confFile /inheritance:r /grant "*S-1-5-18:F" "*S-1-5-32-544:F" "${adminUser}:M" "${operUser}:R" | Out-Null
icacls $privDir /inheritance:r /grant "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F" "${operUser}:(OI)(CI)M" | Out-Null
icacls $privLog /inheritance:r /grant "*S-1-5-18:F" "*S-1-5-32-544:F" "${operUser}:M" | Out-Null

Write-Host "`n=== ПРАВА NTFS (icacls) ==="
icacls $confFile
icacls $privLog

function Invoke-AsUser {
  param([string]$User, [string]$PlainPass, [string]$ScriptBlockText)
  $sec = ConvertTo-SecureString $PlainPass -AsPlainText -Force
  $cred = New-Object System.Management.Automation.PSCredential("$env:COMPUTERNAME\$User", $sec)
  $outFile = Join-Path $env:TEMP "vver-r4-$User-$(Get-Random).txt"
  $cmd = "try { $ScriptBlockText } catch { Write-Output ('DENIED: ' + `$_.Exception.Message); exit 1 }"
  $p = Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoProfile", "-Command", $cmd) -Credential $cred -NoNewWindow -Wait -PassThru -RedirectStandardOutput $outFile -RedirectStandardError "$outFile.err"
  $stdout = if (Test-Path $outFile) { Get-Content $outFile -Raw } else { "" }
  $stderr = if (Test-Path "$outFile.err") { Get-Content "$outFile.err" -Raw } else { "" }
  Remove-Item $outFile, "$outFile.err" -Force -ErrorAction SilentlyContinue
  return [PSCustomObject]@{ ExitCode = $p.ExitCode; Output = ($stdout + $stderr).Trim() }
}

Write-Host "`n=== 1. ПРОВЕРКА ПОД vver_admin (без повышения прав) ==="
$r1 = Invoke-AsUser $adminUser $adminPassPlain "Add-Content -Path '$confFile' -Value '# admin-check'; Write-Output 'ALLOW_OK: ui.conf updated by vver_admin'"
Write-Host "[vver_admin | РАЗРЕШЕНО: запись ui.conf] ExitCode=$($r1.ExitCode)`n$($r1.Output)"

$r2 = Invoke-AsUser $adminUser $adminPassPlain "Get-Content -Path '$privLog'"
Write-Host "[vver_admin | ЗАПРЕЩЕНО: чтение operator-session.log] ExitCode=$($r2.ExitCode)`n$($r2.Output)"

Write-Host "`n=== 2. ПРОВЕРКА ПОД vver_operator (обычный пользователь) ==="
$r3 = Invoke-AsUser $operUser $operPassPlain "node '$serveScript' --diag --config '$confFile'"
Write-Host "[vver_operator | РАЗРЕШЕНО: запуск --diag и чтение ui.conf] ExitCode=$($r3.ExitCode)`n$($r3.Output)"

$r4 = Invoke-AsUser $operUser $operPassPlain "Add-Content -Path '$confFile' -Value '# operator-hack'"
Write-Host "[vver_operator | ЗАПРЕЩЕНО: запись ui.conf] ExitCode=$($r4.ExitCode)`n$($r4.Output)"

# Убираем проверочный комментарий администратора, чтобы ui.conf остался чистым
(Get-Content $confFile) | Where-Object { $_ -ne '# admin-check' } | Set-Content -Encoding UTF8 $confFile
Write-Host "`nГотово. Для удаления временных учёток после скриншота выполните скрипт с ключом -Cleanup."
