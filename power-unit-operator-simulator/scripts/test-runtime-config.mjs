import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, loadRuntimeConfig, parseConfigText } from '../runtime/config-loader.mjs';

test('parseConfigText: корректно разбирает валидный ui.conf и игнорирует комментарии', () => {
  const content = [
    '# Комментарий',
    'port=3005',
    'host=127.0.0.1',
    'ws_url=ws://127.0.0.1:3010',
    'default_theme=light',
    'stale_timeout_ms=3500',
    'log_level=debug',
  ].join('\n');

  const res = parseConfigText(content);
  assert.equal(res.warnings.length, 0);
  assert.equal(res.values.port, 3005);
  assert.equal(res.values.ws_url, 'ws://127.0.0.1:3010');
  assert.equal(res.values.default_theme, 'light');
  assert.equal(res.values.stale_timeout_ms, 3500);
  assert.equal(res.values.log_level, 'debug');
});

test('parseConfigText: фиксирует номер строки и fallback при повреждённом параметре', () => {
  const content = [
    '# Тест сбоя',
    'host=127.0.0.1',
    'port=abc',
    'bad_line_without_equals',
    'ws_url=http://invalid-scheme',
  ].join('\n');

  const res = parseConfigText(content);
  assert.equal(res.values.host, '127.0.0.1');
  assert.equal(res.values.port, undefined);
  assert.equal(res.warnings.length, 3);
  assert.equal(res.warnings[0].code, 'CONFIG_INVALID_VALUE');
  assert.equal(res.warnings[0].line, 3);
  assert.equal(res.warnings[1].code, 'CONFIG_SYNTAX_ERROR');
  assert.equal(res.warnings[1].line, 4);
  assert.equal(res.warnings[2].code, 'CONFIG_INVALID_VALUE');
  assert.equal(res.warnings[2].line, 5);
});

test('loadRuntimeConfig: соблюдает приоритет env -> file -> default и считает SHA-256', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vver-ui-cfg-'));
  const confPath = path.join(tmpDir, 'ui.conf');
  fs.writeFileSync(confPath, 'port=3002\ndefault_theme=light\n', 'utf8');

  try {
    const res = loadRuntimeConfig({
      configPath: confPath,
      env: { VVER_UI_PORT: '3099' },
    });
    assert.equal(res.configFileExists, true);
    assert.match(res.configSha256, /^[a-f0-9]{64}$/);
    assert.equal(res.config.port, 3099);
    assert.equal(res.sources.port, 'env');
    assert.equal(res.config.default_theme, 'light');
    assert.equal(res.sources.default_theme, 'file');
    assert.equal(res.config.ws_url, DEFAULT_CONFIG.ws_url);
    assert.equal(res.sources.ws_url, 'default');
    assert.equal(res.hasConfigErrors, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('loadRuntimeConfig: при отсутствии ui.conf использует default и выдаёт CONFIG_NOT_FOUND', () => {
  const missingPath = path.join(os.tmpdir(), 'non-existent-vver-ui-conf-12345.conf');
  const res = loadRuntimeConfig({ configPath: missingPath, env: {} });
  assert.equal(res.configFileExists, false);
  assert.equal(res.config.port, DEFAULT_CONFIG.port);
  assert.equal(res.sources.port, 'default');
  assert.equal(res.warnings[0].code, 'CONFIG_NOT_FOUND');
});
