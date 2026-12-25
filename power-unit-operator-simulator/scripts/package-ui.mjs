/**
 * Скрипт формирования версионированного пакета поставки веб-интерфейса инструктора ВВЭР-1200
 * и вычисления контрольной суммы SHA-256.
 *
 * Запуск:
 *   node scripts/package-ui.mjs [--version 1.0.1]
 *
 * Выход:
 *   dist-pkg/vver-ui-<version>.tar.gz
 *   dist-pkg/vver-ui-<version>.tar.gz.sha256
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(PROJECT_DIR, 'build');
const CONFIG_DEFAULT = path.join(PROJECT_DIR, 'config', 'ui.conf.default');
const RUNTIME_DIR = path.join(PROJECT_DIR, 'runtime');
const DIST_PKG_DIR = path.join(PROJECT_DIR, 'dist-pkg');

function getArgVersion(argv) {
  const idx = argv.indexOf('--version');
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1].trim();
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(PROJECT_DIR, 'package.json'), 'utf8'));
  return pkg.version;
}

function getGitCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: PROJECT_DIR,
      encoding: 'utf8',
    }).trim();
  } catch {
    return 'unknown';
  }
}

function copyDirRecursive(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function buildInstallReadme(version) {
  return [
    `# Пакет поставки веб-интерфейса инструктора ВВЭР-1200 (vver-ui ${version})`,
    '',
    '## Состав пакета',
    '- `build/` — оптимизированный production-бандл React 19 (без исходников и node_modules);',
    '- `runtime/serve-ui.mjs`, `runtime/config-loader.mjs` — сервер раздачи статики и самодиагностики (Node.js >= 20, 0 внешних зависимостей);',
    '- `config/ui.conf.default` — шаблон конфигурации по умолчанию (не перезаписывает рабочий `ui.conf` при обновлении);',
    '- `package-meta.json` — метаданные версии и коммита сборки.',
    '',
    '## Быстрая установка на чистом стенде (PowerShell / Windows 11)',
    '1. Сверить контрольную сумму архива:',
    `   Get-FileHash vver-ui-${version}.tar.gz -Algorithm SHA256`,
    '2. Распаковать пакет в каталог приложения:',
    `   tar -xzf vver-ui-${version}.tar.gz -C C:\\vver-ui-stand\\app --strip-components=1`,
    '3. Скопировать шаблон конфигурации (только при первичной установке):',
    '   Copy-Item C:\\vver-ui-stand\\app\\config\\ui.conf.default C:\\vver-ui-stand\\config\\ui.conf',
    '4. Проверить версию и диагностику:',
    '   node C:\\vver-ui-stand\\app\\runtime\\serve-ui.mjs --version',
    '   node C:\\vver-ui-stand\\app\\runtime\\serve-ui.mjs --diag --config C:\\vver-ui-stand\\config\\ui.conf',
    '5. Запустить веб-пульт:',
    '   node C:\\vver-ui-stand\\app\\runtime\\serve-ui.mjs --config C:\\vver-ui-stand\\config\\ui.conf',
    '',
  ].join('\n');
}

function main() {
  const version = getArgVersion(process.argv.slice(2));
  const commit = getGitCommit();

  // Обязательная проверка наличия артефакта сборки и шаблона конфигурации
  if (!fs.existsSync(path.join(BUILD_DIR, 'index.html'))) {
    console.error('[PACKAGE][ERROR] Не найден build/index.html. Сначала выполните: npm run build');
    process.exit(1);
  }
  if (!fs.existsSync(CONFIG_DEFAULT)) {
    console.error('[PACKAGE][ERROR] Не найден обязательный шаблон конфигурации config/ui.conf.default.');
    process.exit(1);
  }

  const pkgName = `vver-ui-${version}`;
  const stageRoot = path.join(DIST_PKG_DIR, 'staging');
  const stageDir = path.join(stageRoot, pkgName);

  fs.rmSync(stageRoot, { recursive: true, force: true });
  fs.mkdirSync(DIST_PKG_DIR, { recursive: true });
  fs.mkdirSync(path.join(stageDir, 'config'), { recursive: true });

  copyDirRecursive(BUILD_DIR, path.join(stageDir, 'build'));
  copyDirRecursive(RUNTIME_DIR, path.join(stageDir, 'runtime'));
  fs.copyFileSync(CONFIG_DEFAULT, path.join(stageDir, 'config', 'ui.conf.default'));

  const meta = {
    name: 'power-unit-operator-simulator',
    packageName: pkgName,
    version,
    commit,
    buildDate: new Date().toISOString(),
    nodeMinVersion: '20.0.0',
    runtimeDependencies: 0,
  };
  fs.writeFileSync(path.join(stageDir, 'package-meta.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(stageDir, 'INSTALL.md'), buildInstallReadme(version), 'utf8');

  const archiveName = `${pkgName}.tar.gz`;
  const archivePath = path.join(DIST_PKG_DIR, archiveName);
  fs.rmSync(archivePath, { force: true });

  execFileSync('tar', ['-czf', archivePath, '-C', stageRoot, pkgName], { stdio: 'inherit' });
  fs.rmSync(stageRoot, { recursive: true, force: true });

  const archiveBuffer = fs.readFileSync(archivePath);
  const sha256 = crypto.createHash('sha256').update(archiveBuffer).digest('hex');
  const shaFilePath = path.join(DIST_PKG_DIR, `${archiveName}.sha256`);
  fs.writeFileSync(shaFilePath, `${sha256}  ${archiveName}\n`, 'utf8');

  console.log('=== ПАКЕТ ПОСТАВКИ СФОРМИРОВАН ===');
  console.log(`package=${archiveName}`);
  console.log(`version=${version}`);
  console.log(`commit=${commit}`);
  console.log(`size_bytes=${archiveBuffer.length}`);
  console.log(`sha256=${sha256}`);
  console.log(`archive_path=${archivePath}`);
  console.log(`checksum_path=${shaFilePath}`);
}

main();
