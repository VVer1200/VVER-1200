# Руководство по установке, настройке и обслуживанию веб-интерфейса инструктора ВВЭР-1200 (`power-unit-operator-simulator`)

> **Раздел:** Личный участок веб-интерфейса инструктора (`power-unit-operator-simulator`)  
> **Автор:** Яриш Арина Дмитриевна, гр. С322  
> **Практическая работа:** МДК.03.02 ПЗ № 5  
> **Целевая платформа:** Windows 11 (x64, PowerShell 5.1+) / Ubuntu Linux 24.04 LTS, Node.js `>= 20.x` LTS  

---

## 1. Назначение и состав пакета поставки

Поставляемый версионированный архив `vver-ui-<version>.tar.gz` (сопровождается файлом контрольной суммы `vver-ui-<version>.tar.gz.sha256`) предназначен для развёртывания веб-пульта инструктора без исходного кода (`src/`), без компилятора Webpack/Babel и без каталога `node_modules`.

**Состав пакета:**
- `build/` — оптимизированный статический production-бандл React 19.1.1 (HTML, JS, CSS, изображения `/assets/`);
- `runtime/serve-ui.mjs`, `runtime/config-loader.mjs` — автономный сервер раздачи SPA, генератор `/runtime-config.js`, эндпоинт `/api/ui-health` и CLI-инструмент диагностики/резервного копирования (0 внешних npm-зависимостей);
- `config/ui.conf.default` — шаблон конфигурации по умолчанию (при обновлении рабочий `ui.conf` не перезаписывается);
- `package-meta.json` — версия, краткий хэш коммита и дата сборки;
- `INSTALL.md` — краткая памятка установки внутри пакета.

---

## 2. Платформенные зависимости

| Компонент | Назначение | Версия | Источник |
|---|---|---|---|
| Node.js (runtime) | Исполнение `runtime/serve-ui.mjs`, раздача статики и CLI `--diag` / `--backup` / `--restore` | `>= 20.x` LTS (проверено на `20.x` CI и `24.20.0` стенда) | Системный пакет ОС |
| Утилита `tar` (`bsdtar` / GNU `tar`) | Распаковка архива `vver-ui-<version>.tar.gz` | Встроенная в Windows 11 (`bsdtar 3.8.9`) / Linux | Системный пакет ОС |
| Веб-браузер (Chrome / Edge / Firefox) | Отображение SPA БЩУ, WebSocket-клиент, `localStorage` | Актуальная версия с поддержкой ES2020 и WebSocket | Окружение рабочего места |
| TCP-порт веб-пульта (`port`) | Доступ браузера к интерфейсу и `/api/ui-health` | По умолчанию `3001` (диапазон `1024..65535`, настраивается в `ui.conf`) | Сетевой ресурс ОС |
| Сервер симуляции `VVER_1200_Sim_Server` *(опционально для живой телеметрии)* | Поток телеметрии `20 Гц` по WebSocket (`ws_url`) | `v1.0.0`, порт `3000` (по умолчанию) | Общий компонент проекта |
| `react`, `react-dom`, `react-scripts`, `eslint` *(только этап сборки)* | Сборка `build/` и тесты в CI | Зафиксированы в `package.json` и `package-lock.json` (`react 19.1.1`, `react-scripts 5.0.1`) | Манифест и файл блокировки (не входят в runtime-пакет) |

---

## 3. Варианты конфигурации и обоснование выбора

| Вариант | Суть | Недостатки / оценка |
|---|---|---|
| **(а) Встраивание на этапе сборки (`REACT_APP_*` в `.env`)** | Параметры фиксируются Webpack при `npm run build`. | Изменение адреса сервера или темы требует пересборки пакета и выпуска нового артефакта; неудобно при эксплуатации. |
| **(б) Выбран: шаблон `config/ui.conf.default` в пакете + рабочий `config/ui.conf` администратора + переопределение через `VVER_UI_*`** | Пакет содержит только шаблон `ui.conf.default`; администратор копирует его в отдельный каталог `config/ui.conf`; `serve-ui.mjs` читает файл при старте и отдаёт `/runtime-config.js` браузеру без пересборки. | Не требует пересборки при смене порта/URL/темы; сохраняет настройки при обновлении; разделяет права администратора (`ui.conf`) и оператора (переменные окружения для разового запуска). Секреты в файл не включаются. |
| **(в) Только браузерный `localStorage`** | Настройки задаёт каждый пользователь в браузере. | Невозможно задать TCP-порт HTTP-сервера и единый адрес стенда; настройки расходятся между браузерами и учётными записями. |

### Параметры `ui.conf` и приоритет источников
Приоритет: **переменная окружения (`source=env`) → файл `ui.conf` (`source=file`) → значение по умолчанию (`source=default`)**.

| Параметр в `ui.conf` | Переменная окружения | По умолчанию | Допустимые значения |
|---|---|---|---|
| `port` | `VVER_UI_PORT` | `3001` | Целое `1024..65535` |
| `host` | `VVER_UI_HOST` | `127.0.0.1` | `127.0.0.1`, `localhost`, `0.0.0.0` |
| `ws_url` | `VVER_UI_WS_URL` | `ws://localhost:3000` | URL со схемой `ws://` или `wss://` |
| `default_theme` | `VVER_UI_THEME` | `dark` | `dark` или `light` |
| `stale_timeout_ms` | `VVER_UI_STALE_TIMEOUT_MS` | `2000` | Целое `500..30000` (мс) |
| `log_level` | `VVER_UI_LOG_LEVEL` | `info` | `error`, `warn`, `info`, `debug` |

---

## 4. Установка из пакета поставки на чистом стенде (Windows 11 / PowerShell)

1. Проверить наличие Node.js `>= 20.x`:
   ```powershell
   node -v
   ```
2. Сверить контрольную сумму полученного архива `vver-ui-1.0.0.tar.gz` с файлом `vver-ui-1.0.0.tar.gz.sha256`:
   ```powershell
   Get-FileHash .\vver-ui-1.0.0.tar.gz -Algorithm SHA256
   Get-Content .\vver-ui-1.0.0.tar.gz.sha256
   ```
3. Создать целевые каталоги установки (вне каталога разработки) и распаковать пакет:
   ```powershell
   $stand = "C:\Users\$env:USERNAME\vver-ui-clean-stand"
   New-Item -ItemType Directory -Force -Path "$stand\app", "$stand\config", "$stand\backup" | Out-Null
   tar -xzf .\vver-ui-1.0.0.tar.gz -C "$stand\app" --strip-components=1
   ```
4. При первичной установке скопировать шаблон конфигурации в рабочий файл:
   ```powershell
   Copy-Item "$stand\app\config\ui.conf.default" "$stand\config\ui.conf"
   ```
5. Выполнить проверку версии и встроенную самодиагностику:
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --version
   node "$stand\app\runtime\serve-ui.mjs" --diag --config "$stand\config\ui.conf"
   ```
   Ожидается: `status=OK`, `bundle_integrity=OK`, `warnings=0`, код возврата `0`.
6. Запустить веб-пульт и проверить доступность:
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --config "$stand\config\ui.conf"
   ```
   В отдельном окне PowerShell проверить встроенный эндпоинт здоровья:
   ```powershell
   Invoke-RestMethod -Uri "http://127.0.0.1:3001/api/ui-health"
   ```

---

## 5. Категории пользователей и минимально необходимые права

| Категория (учётная запись ОС) | Назначение | Права на `$stand\app` и `$stand\config\ui.conf` | Права на личный журнал оператора |
|---|---|---|---|
| Администратор стенда (`vver_admin`) | Установка, обновление, изменение общей конфигурации `ui.conf` | Полный доступ (чтение и запись) | Запрещено чтение закрытого личного журнала оператора (принцип минимальных прав) |
| Оператор / инструктор (`vver_operator`) | Запуск `serve-ui.mjs`, чтение конфигурации, работа в браузере, запись собственного журнала в профиль | Только чтение (`RX` / `R`); запись запрещена (`Access Denied`) | Полный доступ к собственному журналу в личном профиле (`%LOCALAPPDATA%\vver-ui\ui-runtime.log`) |

Скрипт настройки и проверки прав доступа в Windows PowerShell (от имени администратора): `power-unit-operator-simulator/scripts/verify-access-windows.ps1`.

---

## 6. Встроенные средства контроля функционирования и диагностика сбоев

- **CLI-самодиагностика:** `node <app>\runtime\serve-ui.mjs --diag --config <ui.conf>` — проверяет целостность `build/index.html` и `build/asset-manifest.json`, валидирует каждую строку `ui.conf` с указанием номера строки, выводит SHA-256 конфигурации и источники (`source=env|file|default`). При ошибках конфигурации или повреждении бандла возвращает код `2`.
- **HTTP-диагностика:** `GET /api/ui-health` — возвращает JSON со статусом (`OK`/`DEGRADED`), версией, аптаймом, SHA-256 конфигурации и предупреждениями.
- **Журнал работы:** `%LOCALAPPDATA%\vver-ui\ui-runtime.log` (или `--log-file <путь>`).
- **Конфликт порта (`EADDRINUSE`):** если порт `3001` занят сторонним приложением, `serve-ui.mjs` завершается с кодом `3` и точным указанием изменить параметр `port` в `ui.conf` или задать `VVER_UI_PORT`.

---

## 7. Обновление версии с сохранением конфигурации

1. Остановить работающий процесс `serve-ui.mjs` (`Ctrl + C`).
2. Зафиксировать контрольную сумму рабочего файла `config\ui.conf`:
   ```powershell
   Get-FileHash "$stand\config\ui.conf" -Algorithm SHA256
   ```
3. Сверить SHA-256 нового пакета `vver-ui-1.0.1.tar.gz`, очистить только каталог `app` (не затрагивая `config\ui.conf`) и распаковать новую версию:
   ```powershell
   Remove-Item -Recurse -Force "$stand\app\*"
   tar -xzf .\vver-ui-1.0.1.tar.gz -C "$stand\app" --strip-components=1
   ```
4. Проверить новую версию, неизменность `ui.conf` и работоспособность:
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --version
   Get-FileHash "$stand\config\ui.conf" -Algorithm SHA256
   node "$stand\app\runtime\serve-ui.mjs" --diag --config "$stand\config\ui.conf"
   ```

---

## 8. Резервное копирование и восстановление сохраняемого состояния

Изменяемым сохраняемым состоянием установленного экземпляра является файл конфигурации администратора `config\ui.conf`.

1. **Создание резервной копии (с манифестом SHA-256):**
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --backup "$stand\backup" --config "$stand\config\ui.conf"
   ```
2. **Восстановление из резервной копии со сверкой SHA-256:**
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --restore "$stand\backup" --config "$stand\config\ui.conf"
   ```
3. **Проверка после восстановления:**
   ```powershell
   node "$stand\app\runtime\serve-ui.mjs" --diag --config "$stand\config\ui.conf"
   ```
   Подтверждением восстановления являются совпадение `SHA-256` (`MATCH`) и возврат источников параметров к `source=file`.
