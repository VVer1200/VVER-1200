# Эксперименты и наблюдения для практических работ (МДК.01.04 ПЗ № 3–4)

Скрипты для участка `VVER_1200_Sim_Server` (наблюдение процесса сервера, трассировка, двухпроцессный IPC, отказоустойчивость файлового I/O, бенчмарки моделей исполнения).

## Подготовка

Перед запуском скриптов из каталога `VVER_1200_Sim_Server` должны быть установлены зависимости и выполнена сборка в `dist/`:

```powershell
cd VVER_1200_Sim_Server
npm install
npm run build
```

## ПЗ № 3 — Системные ресурсы и границы программного модуля

Запуск из каталога `VVER_1200_Sim_Server`:

- `node src/experiments/pz03-process-obs.mjs` — наблюдение процесса `dist/server.js` в 3 состояниях (`Get-Process`, `Get-NetTCPConnection`, порт 3000) → `results/pz03_process_obs.json`.
- `node src/experiments/pz03-trace.mjs` — трассировка системных событий Node.js (`--trace-events-enabled`, категории `net`/`fs`); трасса сохраняется во временный каталог ОС (`os.tmpdir()`).
- `node src/experiments/pz03-ipc-demo.mjs obs` — наблюдение двухпроцессного TCP-обмена (`pz03-ipc-sender.mjs` ↔ `pz03-ipc-receiver.mjs`) с 4-байтовым кадрированием и чанкованным кадром.
- `node src/experiments/pz03-ipc-demo.mjs close` — проверка поведения при закрытии передатчика (`clean EOF`), обрыве посреди кадра (`ERR_TRUNCATED_FRAME`) и закрытии приёмника (`ECONNRESET`).
- `node src/experiments/pz03-resource-faults.mjs` — проверка 4 случаев отказа при атомарном сохранении журнала защит (`saveProtectionSnapshot` во временной песочнице ОС) → `results/pz03_faults.json`.

## ПЗ № 4 — Модели исполнения и инженерный эксперимент

Запуск из каталога `VVER_1200_Sim_Server`:

- `node src/experiments/pz04-cpu-bench.mjs` — CPU-bound (2 000 000 расчётов `SteamTables`, `seq` vs `worker_threads` при `p = 2, 4, 8, 20`) → `results/pz04_cpu.json`.
- `node src/experiments/pz04-io-bench.mjs` — I/O-bound (чтение 64 файлов телеметрии синхронно vs конкурентно `k = 4, 8, 16`) → `results/pz04_io.json`.
- `node src/experiments/pz04-race-bench.mjs` — воспроизведение гонки на `SharedArrayBuffer` (4 потока × 5000), устранение (`Atomics.add`, локальные счётчики) и замер стоимости синхронизации → `results/pz04_race.json`.
- `node src/experiments/pz04-candidate-bench.mjs` — эксперимент для модуля-кандидата `ReactorEngine.step` (1 000 шагов: основной поток vs `worker_threads`, обоснование [`ADR-002.md`](../../../docs/adr/ADR-002.md)) → `results/pz04_candidate.json`.
