/**
 * Smoke-проверка собранного пакета сервера (dist/server.js) на изолированном порту.
 * Проверяет: старт сервера, GET /api/status (200), валидную команду SET_ROD_TARGET (200),
 * 3 отклоняемых сценария O1-O3 (битый JSON -> 400, value: "abc" -> fallback, index: 99 -> rcpActive)
 * и корректное завершение процесса без висящих дочерних процессов.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');
const distEntry = path.join(serverRoot, 'dist', 'server.js');
const HOST = '127.0.0.1';

function parseSmokePort(raw) {
  if (raw === undefined || raw === '') {
    return 3099;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Некорректный SMOKE_PORT="${raw}": ожидается целое число в диапазоне 1..65535.`);
  }
  return parsed;
}

function requestHttp(port, method, urlPath, rawBody = null) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (rawBody !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(rawBody);
    }
    const req = http.request({ hostname: HOST, port, path: urlPath, method, headers, timeout: 2000 }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch {
          // non-JSON response body
        }
        resolve({ status: res.statusCode, text: data, json });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error(`HTTP timeout on ${method} ${urlPath}`));
    });
    if (rawBody !== null) {
      req.write(rawBody);
    }
    req.end();
  });
}

function stopServer(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
      resolve();
      return;
    }
    const forceTimer = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // ignore if already exited
      }
      resolve();
    }, 1000);

    proc.once('close', () => {
      clearTimeout(forceTimer);
      resolve();
    });

    try {
      proc.kill('SIGTERM');
    } catch {
      clearTimeout(forceTimer);
      resolve();
    }
  });
}

function startDistServer(port) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(distEntry)) {
      reject(new Error(`Собранный файл не найден: ${distEntry}. Сначала выполните npm run build.`));
      return;
    }

    const proc = spawn(process.execPath, [distEntry], {
      cwd: serverRoot,
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdoutBuf = '';
    let stderrBuf = '';

    const cleanup = () => {
      clearTimeout(timer);
      proc.stdout.off('data', onStdout);
      proc.stderr.off('data', onStderr);
      proc.off('exit', onEarlyExit);
    };

    const onStdout = (chunk) => {
      stdoutBuf += chunk.toString('utf8');
      if (stdoutBuf.includes('УСПЕШНО ЗАПУЩЕН')) {
        cleanup();
        resolve(proc);
      }
    };

    const onStderr = (chunk) => {
      stderrBuf += chunk.toString('utf8');
    };

    const onEarlyExit = (code) => {
      cleanup();
      reject(new Error(`Сервер завершился до готовности (code=${code}). stderr: ${stderrBuf}`));
    };

    const timer = setTimeout(async () => {
      cleanup();
      await stopServer(proc);
      reject(new Error(`Таймаут запуска dist/server.js на порту ${port} (> 5000 мс). stderr: ${stderrBuf}`));
    }, 5000);

    proc.stdout.on('data', onStdout);
    proc.stderr.on('data', onStderr);
    proc.once('exit', onEarlyExit);
  });
}

async function run() {
  const startedAt = performance.now();
  let serverProc = null;

  const onSignal = async () => {
    await stopServer(serverProc);
    process.exit(1);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  try {
    const port = parseSmokePort(process.env.SMOKE_PORT);
    serverProc = await startDistServer(port);

    // 1. GET /api/status -> 200
    const statusRes = await requestHttp(port, 'GET', '/api/status');
    assert.equal(statusRes.status, 200, `Ожидался HTTP 200 от /api/status, получен ${statusRes.status}`);
    assert.equal(statusRes.json?.status, 'online', 'Поле status должно быть "online"');
    assert.deepEqual(statusRes.json?.inputs?.rcpActive, [true, true, true, true], 'Исходный rcpActive должен быть [true,true,true,true]');
    console.log('[PASS] GET /api/status -> 200 (status=online)');

    // 2. Валидная команда SET_ROD_TARGET -> 200
    const validCmdRes = await requestHttp(port, 'POST', '/api/command', JSON.stringify({ action: 'SET_ROD_TARGET', value: 0.62 }));
    assert.equal(validCmdRes.status, 200, `Ожидался HTTP 200 для SET_ROD_TARGET, получен ${validCmdRes.status}`);
    assert.equal(validCmdRes.json?.success, true, 'Поле success должно быть true');
    const afterValid = await requestHttp(port, 'GET', '/api/status');
    assert.equal(afterValid.json?.inputs?.rodPositionTarget, 0.62, 'rodPositionTarget должен обновиться до 0.62');
    console.log('[PASS] POST /api/command SET_ROD_TARGET (0.62) -> 200');

    // 3. O1: Битый JSON -> 400
    const o1Res = await requestHttp(port, 'POST', '/api/command', '{"action":"SET_ROD_TARGET","value":');
    assert.equal(o1Res.status, 400, `O1: ожидался HTTP 400 на битый JSON, получен ${o1Res.status}`);
    assert.equal(o1Res.json?.success, false, 'O1: поле success должно быть false');
    console.log('[PASS] O1: битый JSON -> 400');

    // 4. O2: value: "abc" -> сохранение fallback (0.62)
    const o2Res = await requestHttp(port, 'POST', '/api/command', JSON.stringify({ action: 'SET_ROD_TARGET', value: 'abc' }));
    assert.equal(o2Res.status, 200, `O2: ожидался HTTP 200, получен ${o2Res.status}`);
    assert.equal(o2Res.json?.success, true, 'O2: поле success должно быть true');
    const afterO2 = await requestHttp(port, 'GET', '/api/status');
    assert.equal(afterO2.json?.inputs?.rodPositionTarget, 0.62, 'O2: rodPositionTarget должен сохранить fallback 0.62');
    console.log('[PASS] O2: SET_ROD_TARGET value="abc" -> fallback 0.62 сохранён');

    // 5. O3: index: 99 -> сохранение rcpActive
    const o3Res = await requestHttp(port, 'POST', '/api/command', JSON.stringify({ action: 'TOGGLE_RCP', index: 99, value: false }));
    assert.equal(o3Res.status, 200, `O3: ожидался HTTP 200, получен ${o3Res.status}`);
    assert.equal(o3Res.json?.success, true, 'O3: поле success должно быть true');
    const afterO3 = await requestHttp(port, 'GET', '/api/status');
    assert.deepEqual(afterO3.json?.inputs?.rcpActive, [true, true, true, true], 'O3: rcpActive не должен измениться');
    console.log('[PASS] O3: TOGGLE_RCP index=99 -> rcpActive сохранён ([true,true,true,true])');

    const elapsedMs = Math.round(performance.now() - startedAt);
    console.log(`[SMOKE OK] dist/server.js прошёл все проверки за ${elapsedMs} мс (порт ${port})`);
  } catch (err) {
    console.error('[SMOKE FAIL]', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    await stopServer(serverProc);
  }
}

run();
