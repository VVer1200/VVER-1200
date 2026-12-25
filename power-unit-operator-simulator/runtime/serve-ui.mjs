#!/usr/bin/env node
/**
 * Служба запуска, диагностики и обслуживания поставляемого пакета
 * веб-интерфейса инструктора ВВЭР-1200 (power-unit-operator-simulator).
 *
 * Не требует внешних npm-зависимостей (Node.js >= 20).
 * Поддерживаемые режимы:
 *   --version              Вывод версии пакета, коммита и даты сборки
 *   --diag                 Встроенная самодиагностика конфигурации и пакета
 *   --config <путь>        Путь к файлу конфигурации ui.conf
 *   --log-file <путь>      Путь к файлу журнала (по умолчанию в профиле пользователя)
 *   --backup <каталог>     Резервное копирование ui.conf с манифестом SHA-256
 *   --restore <каталог>    Восстановление ui.conf из резервной копии со сверкой SHA-256
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRuntimeConfig } from './config-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(APP_ROOT, 'build');
const META_PATH = path.join(APP_ROOT, 'package-meta.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function parseArgs(argv) {
  const args = {
    version: false,
    diag: false,
    config: process.env.VVER_UI_CONFIG || path.join(APP_ROOT, 'config', 'ui.conf'),
    logFile: process.env.VVER_UI_LOG_FILE || getDefaultLogPath(),
    backupDir: null,
    restoreDir: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--version' || token === '-v') {
      args.version = true;
    } else if (token === '--diag') {
      args.diag = true;
    } else if (token === '--config' && argv[i + 1]) {
      args.config = path.resolve(argv[++i]);
    } else if (token === '--log-file' && argv[i + 1]) {
      args.logFile = path.resolve(argv[++i]);
    } else if (token === '--backup' && argv[i + 1]) {
      args.backupDir = path.resolve(argv[++i]);
    } else if (token === '--restore' && argv[i + 1]) {
      args.restoreDir = path.resolve(argv[++i]);
    }
  }
  return args;
}

function getDefaultLogPath() {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'vver-ui', 'ui-runtime.log');
  }
  return path.join(os.homedir(), '.local', 'state', 'vver-ui', 'ui-runtime.log');
}

function readPackageMeta() {
  if (fs.existsSync(META_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
    } catch {
      // fallback below
    }
  }
  const pkgPath = path.join(APP_ROOT, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return {
      name: pkg.name,
      version: pkg.version,
      commit: 'dev-workspace',
      buildDate: 'local',
      nodeMinVersion: '20.0.0',
    };
  }
  return {
    name: 'power-unit-operator-simulator',
    version: 'unknown',
    commit: 'unknown',
    buildDate: 'unknown',
    nodeMinVersion: '20.0.0',
  };
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function appendLog(logFile, level, message) {
  const line = `[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}\n`;
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, line, 'utf8');
  } catch {
    // Ошибка записи в пользовательский лог не должна ронять диагностику
  }
}

function runBackup(configPath, backupDir, meta) {
  if (!fs.existsSync(configPath)) {
    console.error(`[BACKUP][ERROR] Файл конфигурации '${configPath}' не найден.`);
    process.exit(1);
  }
  fs.mkdirSync(backupDir, { recursive: true });
  const targetConf = path.join(backupDir, 'ui.conf.bak');
  fs.copyFileSync(configPath, targetConf);
  const hash = sha256File(targetConf);
  const manifest = {
    createdAt: new Date().toISOString(),
    packageVersion: meta.version,
    sourcePath: configPath,
    backupFile: 'ui.conf.bak',
    sha256: hash,
  };
  const manifestPath = path.join(backupDir, 'backup-manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`[BACKUP][OK] Резервная копия создана: ${targetConf}`);
  console.log(`[BACKUP][OK] SHA-256: ${hash}`);
  console.log(`[BACKUP][OK] Манифест: ${manifestPath}`);
}

function runRestore(configPath, restoreDir) {
  const manifestPath = path.join(restoreDir, 'backup-manifest.json');
  const backupFile = path.join(restoreDir, 'ui.conf.bak');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(backupFile)) {
    console.error(`[RESTORE][ERROR] В каталоге '${restoreDir}' отсутствуют ui.conf.bak или backup-manifest.json.`);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const backupHash = sha256File(backupFile);
  if (backupHash !== manifest.sha256) {
    console.error(`[RESTORE][ERROR] Контрольная сумма резервной копии не совпадает (ожидалось ${manifest.sha256}, фактически ${backupHash}).`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.copyFileSync(backupFile, configPath);
  const restoredHash = sha256File(configPath);
  console.log(`[RESTORE][OK] Конфигурация восстановлена в: ${configPath}`);
  console.log(`[RESTORE][OK] SHA-256 исходной копии:  ${manifest.sha256}`);
  console.log(`[RESTORE][OK] SHA-256 после восст.:    ${restoredHash}`);
  console.log(`[RESTORE][OK] Совпадение SHA-256:      ${restoredHash === manifest.sha256 ? 'MATCH' : 'MISMATCH'}`);
}

function buildDiagnosticsReport(args, meta) {
  const loaded = loadRuntimeConfig({ configPath: args.config });
  const indexHtmlPath = path.join(BUILD_DIR, 'index.html');
  const assetManifestPath = path.join(BUILD_DIR, 'asset-manifest.json');
  const buildOk = fs.existsSync(indexHtmlPath) && fs.existsSync(assetManifestPath);

  const bundleIssues = [];
  if (!fs.existsSync(indexHtmlPath)) {
    bundleIssues.push({
      code: 'BUNDLE_MISSING_INDEX',
      message: `Отсутствует обязательный файл сборки: ${indexHtmlPath}`,
    });
  }
  if (!fs.existsSync(assetManifestPath)) {
    bundleIssues.push({
      code: 'BUNDLE_MISSING_MANIFEST',
      message: `Отсутствует манифест ресурсов сборки: ${assetManifestPath}`,
    });
  }

  const status = !buildOk
    ? 'ERROR'
    : loaded.hasConfigErrors
      ? 'DEGRADED'
      : 'OK';

  return {
    status,
    package: meta,
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      user: os.userInfo().username,
      appRoot: APP_ROOT,
      logFile: args.logFile,
    },
    configFile: {
      path: loaded.configPath,
      exists: loaded.configFileExists,
      sha256: loaded.configSha256,
    },
    effectiveConfig: loaded.config,
    sources: loaded.sources,
    warnings: [...loaded.warnings, ...bundleIssues],
    buildOk,
    hasConfigErrors: loaded.hasConfigErrors,
  };
}

function printDiag(report, logFile) {
  console.log('=== ВСТРОЕННАЯ ДИАГНОСТИКА ВЕБ-ПУЛЬТА ВВЭР-1200 ===');
  console.log(`status=${report.status}`);
  console.log(`version=${report.package.version} commit=${report.package.commit} built=${report.package.buildDate}`);
  console.log(`runtime=node ${report.runtime.nodeVersion} (${report.runtime.platform}/${report.runtime.arch}) user=${report.runtime.user}`);
  console.log(`config_path=${report.configFile.path} exists=${report.configFile.exists} sha256=${report.configFile.sha256 || 'none'}`);
  console.log(`bundle_integrity=${report.buildOk ? 'OK' : 'FAIL'}`);
  for (const [key, val] of Object.entries(report.effectiveConfig)) {
    console.log(`param ${key}=${val} source=${report.sources[key]}`);
  }
  if (report.warnings.length === 0) {
    console.log('warnings=0');
  } else {
    console.log(`warnings=${report.warnings.length}`);
    for (const w of report.warnings) {
      const linePart = w.line ? ` line=${w.line}` : '';
      console.log(`  [${w.code}]${linePart} ${w.message}`);
    }
  }
  appendLog(
    logFile,
    report.status === 'OK' ? 'info' : 'warn',
    `diag status=${report.status} version=${report.package.version} config=${report.configFile.path} warnings=${report.warnings.length}`
  );
}

function startServer(args, meta) {
  const report = buildDiagnosticsReport(args, meta);
  if (!report.buildOk) {
    printDiag(report, args.logFile);
    process.exit(2);
  }

  const { host, port, ws_url: wsUrl, default_theme: defaultTheme, stale_timeout_ms: staleTimeoutMs } = report.effectiveConfig;
  const startedAt = Date.now();

  const runtimeConfigJs = [
    '/* Runtime configuration generated by serve-ui.mjs */',
    `window.__VVER_UI_CONFIG__ = Object.freeze(${JSON.stringify({
      version: meta.version,
      commit: meta.commit,
      wsUrl,
      defaultTheme,
      staleTimeoutMs,
      sources: report.sources,
    })});`,
  ].join('\n');

  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];

    if (rawUrl === '/runtime-config.js' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(runtimeConfigJs);
      return;
    }

    if (rawUrl === '/api/ui-health' && req.method === 'GET') {
      const liveDiag = buildDiagnosticsReport(args, meta);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({
        status: liveDiag.status,
        version: meta.version,
        commit: meta.commit,
        uptimeSec: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
        configPath: liveDiag.configFile.path,
        configSha256: liveDiag.configFile.sha256,
        effectiveConfig: liveDiag.effectiveConfig,
        sources: liveDiag.sources,
        warnings: liveDiag.warnings,
      }, null, 2));
      return;
    }

    const normalized = path.normalize(rawUrl).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(BUILD_DIR, normalized === '/' || normalized === '\\' ? 'index.html' : normalized);
    if (!filePath.startsWith(BUILD_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(BUILD_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      const msg = `Порт ${port} на адресе ${host} уже занят другим приложением (EADDRINUSE). Измените параметр 'port' в ${args.config} или задайте VVER_UI_PORT.`;
      console.error(`[SERVER][ERROR] ${msg}`);
      appendLog(args.logFile, 'error', msg);
      process.exit(3);
    }
    console.error(`[SERVER][ERROR] ${err.message}`);
    appendLog(args.logFile, 'error', err.message);
    process.exit(1);
  });

  server.listen(port, host, () => {
    const startMsg = `Веб-пульт ВВЭР-1200 v${meta.version} запущен: http://${host}:${port} (ws_url=${wsUrl}, theme=${defaultTheme}, config=${args.config})`;
    console.log(`[SERVER][OK] ${startMsg}`);
    console.log(`[SERVER][OK] Эндпоинт диагностики: http://${host}:${port}/api/ui-health`);
    if (report.warnings.length > 0) {
      for (const w of report.warnings) {
        console.warn(`[SERVER][WARN] [${w.code}] ${w.message}`);
      }
    }
    appendLog(args.logFile, 'info', startMsg);
  });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const meta = readPackageMeta();

  if (args.version) {
    console.log(`${meta.name} ${meta.version} (commit=${meta.commit}, built=${meta.buildDate})`);
    return;
  }

  if (args.backupDir) {
    runBackup(args.config, args.backupDir, meta);
    return;
  }

  if (args.restoreDir) {
    runRestore(args.config, args.restoreDir);
    return;
  }

  if (args.diag) {
    const report = buildDiagnosticsReport(args, meta);
    printDiag(report, args.logFile);
    if (!report.buildOk || report.hasConfigErrors) {
      process.exit(2);
    }
    return;
  }

  startServer(args, meta);
}

main();
