/**
 * Модуль загрузки и валидации конфигурации веб-интерфейса инструктора ВВЭР-1200.
 * Приоритет источников: переменные окружения (env) -> файл ui.conf (file) -> значения по умолчанию (default).
 * Не требует внешних npm-зависимостей (только стандартная библиотека Node.js >= 20).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';

export const DEFAULT_CONFIG = Object.freeze({
  port: 3001,
  host: '127.0.0.1',
  ws_url: 'ws://localhost:3000',
  default_theme: 'dark',
  stale_timeout_ms: 2000,
  log_level: 'info',
});

export const ENV_MAP = Object.freeze({
  port: 'VVER_UI_PORT',
  host: 'VVER_UI_HOST',
  ws_url: 'VVER_UI_WS_URL',
  default_theme: 'VVER_UI_THEME',
  stale_timeout_ms: 'VVER_UI_STALE_TIMEOUT_MS',
  log_level: 'VVER_UI_LOG_LEVEL',
});

const ALLOWED_THEMES = new Set(['dark', 'light']);
const ALLOWED_LOG_LEVELS = new Set(['error', 'warn', 'info', 'debug']);
const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost', '0.0.0.0']);

export function validateParameter(key, rawValue) {
  const value = String(rawValue).trim();

  switch (key) {
    case 'port': {
      if (!/^\d+$/.test(value)) {
        return { ok: false, reason: `некорректный порт '${value}' (ожидается целое число 1024..65535)` };
      }
      const num = Number.parseInt(value, 10);
      if (num < 1024 || num > 65535) {
        return { ok: false, reason: `порт ${num} вне допустимого диапазона 1024..65535` };
      }
      return { ok: true, value: num };
    }
    case 'host': {
      if (!ALLOWED_HOSTS.has(value)) {
        return { ok: false, reason: `недопустимый адрес привязки '${value}' (разрешены: 127.0.0.1, localhost, 0.0.0.0)` };
      }
      return { ok: true, value };
    }
    case 'ws_url': {
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
          return { ok: false, reason: `недопустимый протокол '${parsed.protocol}' (ожидается ws:// или wss://)` };
        }
        return { ok: true, value };
      } catch {
        return { ok: false, reason: `некорректный URL WebSocket '${value}'` };
      }
    }
    case 'default_theme': {
      if (!ALLOWED_THEMES.has(value)) {
        return { ok: false, reason: `недопустимая тема '${value}' (ожидается dark или light)` };
      }
      return { ok: true, value };
    }
    case 'stale_timeout_ms': {
      if (!/^\d+$/.test(value)) {
        return { ok: false, reason: `некорректный таймаут '${value}' (ожидается целое число 500..30000 мс)` };
      }
      const num = Number.parseInt(value, 10);
      if (num < 500 || num > 30000) {
        return { ok: false, reason: `таймаут ${num} мс вне допустимого диапазона 500..30000` };
      }
      return { ok: true, value: num };
    }
    case 'log_level': {
      if (!ALLOWED_LOG_LEVELS.has(value)) {
        return { ok: false, reason: `недопустимый уровень журнала '${value}' (ожидается error, warn, info или debug)` };
      }
      return { ok: true, value };
    }
    default:
      return { ok: false, reason: `неизвестный параметр конфигурации '${key}'` };
  }
}

export function parseConfigText(text) {
  const values = {};
  const lineNumbers = {};
  const warnings = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) {
      continue;
    }

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      warnings.push({
        code: 'CONFIG_SYNTAX_ERROR',
        line: lineNo,
        key: null,
        message: `Строка ${lineNo}: синтаксическая ошибка (отсутствует разделитель '=')`,
      });
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1).trim();

    if (!Object.prototype.hasOwnProperty.call(DEFAULT_CONFIG, key)) {
      warnings.push({
        code: 'CONFIG_UNKNOWN_KEY',
        line: lineNo,
        key,
        message: `Строка ${lineNo}: неизвестный параметр '${key}' проигнорирован`,
      });
      continue;
    }

    const check = validateParameter(key, rawValue);
    if (!check.ok) {
      warnings.push({
        code: 'CONFIG_INVALID_VALUE',
        line: lineNo,
        key,
        message: `Строка ${lineNo}: параметр '${key}' — ${check.reason}; применено значение по умолчанию (${DEFAULT_CONFIG[key]})`,
      });
      continue;
    }

    values[key] = check.value;
    lineNumbers[key] = lineNo;
  }

  return { values, lineNumbers, warnings };
}

export function loadRuntimeConfig({ configPath, env = process.env } = {}) {
  const config = { ...DEFAULT_CONFIG };
  const sources = Object.fromEntries(Object.keys(DEFAULT_CONFIG).map((k) => [k, 'default']));
  const warnings = [];
  let configFileExists = false;
  let configSha256 = null;

  if (configPath) {
    if (!fs.existsSync(configPath)) {
      warnings.push({
        code: 'CONFIG_NOT_FOUND',
        line: null,
        key: null,
        message: `Файл конфигурации '${configPath}' не найден; используются значения по умолчанию (source=default)`,
      });
    } else {
      try {
        const rawBuffer = fs.readFileSync(configPath);
        configFileExists = true;
        configSha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');
        const parsed = parseConfigText(rawBuffer.toString('utf8'));
        warnings.push(...parsed.warnings);
        for (const [key, val] of Object.entries(parsed.values)) {
          config[key] = val;
          sources[key] = 'file';
        }
      } catch (err) {
        warnings.push({
          code: 'CONFIG_READ_ERROR',
          line: null,
          key: null,
          message: `Ошибка чтения файла конфигурации '${configPath}': ${err.code || err.message}`,
        });
      }
    }
  }

  for (const [key, envName] of Object.entries(ENV_MAP)) {
    const envRaw = env[envName];
    if (envRaw === undefined || envRaw === '') {
      continue;
    }
    const check = validateParameter(key, envRaw);
    if (!check.ok) {
      warnings.push({
        code: 'ENV_INVALID_VALUE',
        line: null,
        key,
        message: `Переменная окружения ${envName}: ${check.reason}; сохранено значение из ${sources[key]} (${config[key]})`,
      });
      continue;
    }
    config[key] = check.value;
    sources[key] = 'env';
  }

  const hasConfigErrors = warnings.some((w) =>
    w.code === 'CONFIG_SYNTAX_ERROR' ||
    w.code === 'CONFIG_INVALID_VALUE' ||
    w.code === 'CONFIG_READ_ERROR' ||
    w.code === 'ENV_INVALID_VALUE'
  );

  return {
    config,
    sources,
    warnings,
    configPath: configPath || null,
    configFileExists,
    configSha256,
    hasConfigErrors,
  };
}
