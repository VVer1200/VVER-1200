# Эксперименты и стенды для практических работ (МДК.01.04 ПР № 3–4, МДК.03.02 ПР № 3–4)

Изолированный набор скриптов для проверки участка `simulatorService.js` (WebSocket 20 Гц, троттлинг 70 мс) и `VVER_1200_Sim_Server` без изменения рабочего кода приложения.

## Состав и запуск (из корня репозитория)

### МДК.01.04 ПР № 3 (системные ресурсы, IPC, отказы)
- `node reports/experiments/run_pz03_obs.mjs` — наблюдение процесса `VVER_1200_Sim_Server` в 3 состояниях (`Get-Process`, `Get-NetTCPConnection`).
- `node reports/experiments/run_pz03_trace.mjs` — трассировка системных событий Node.js (`--trace-events-enabled`).
- `node reports/experiments/run_pz03_ipc_demo.mjs obs` / `close` — межпроцессный обмен (`pz03_ipc_sender.mjs` ↔ `pz03_ipc_receiver.mjs`) с кадрированием `4B UInt32BE + JSON`, проверкой `chunked` и `EOF`.
- `node reports/experiments/run_pz03_resource_faults.mjs` — проверка 4 случаев отказа при работе с внешним файлом `alarm_journal.json`.

### МДК.01.04 ПР № 4 (модели исполнения и эксперименты)
- `node reports/experiments/run_pz04_cpu.mjs` — CPU-bound (`Seq` vs `worker_threads` `p=2,4,8`).
- `node reports/experiments/run_pz04_io.mjs` — I/O-bound (`readFileSync` vs `fs.promises.readFile` `k=4,8,16`).
- `node reports/experiments/run_pz04_race.mjs` — воспроизведение и устранение гонки в `SharedArrayBuffer` (`Atomics.add` и локальные счётчики).
- `node reports/experiments/run_pz04_throttle.mjs` — сравнение базовой линии (`0 мс`) и троттлинга (`70 мс`) на потоке `20 Гц`.

### МДК.03.02 ПР № 3–4 (метрики, диагностика, отказы, регрессия)
- `node reports/experiments/run_pz0302_metrics.mjs` — расчёт метрик Холстеда и цикломатической сложности (`_handleTelemetry`).
- `node --expose-gc --trace-warnings reports/experiments/run_pz0302_diag.mjs` — динамическая диагностика кучи V8 и активных ресурсов.
- `node reports/experiments/run_pz0302_faults.mjs` — внесение отказов `О1–О3` (битый JSON, `powerPct: undefined`, закрытый сокет).
- `node reports/experiments/run_pz0302_regression.mjs before` / `after` — регрессионный тест `DEF-1` (до и после исправления в `simulatorService.fixed.js`).
