# Эксплуатационные измерения и эталонный прогон (`VVER_1200_Sim_Server`)

> **Автор и участок:**Миусский Е. А. (`GameCharge`), `VVER_1200_Sim_Server`
> **Исходные данные в репозитории:**`VVER_1200_Sim_Server/src/experiments/results/*.json`

---

## 1. Условия стенда и методика замера

-**Окружение:**ОС Windows (x64), Node.js `v20.20.0` (V8), CPU `Intel(R) Xeon(R) CPU E5-2666 v3 @ 2.90GHz` (20 логических ядер).
-**Базовый сценарий:**непрерывное численное интегрирование `ReactorEngine.step(0.05, inputs)` в номинальном режиме ($Q_{\text{th}} \approx 3198.10$ МВт) и трансляция телеметрии по WebSocket (`20 Гц`) с вводом команды `TOGGLE_RCP`.
-**Методы замера:**
 1. **Время шага ядра (CPU):**`node src/experiments/pz04-candidate-bench.mjs` — 2 прогревочных прогона + 5 повторов по `1 000` шагов (`pz04_candidate.json`).
 2. **Ресурсы процесса ОС под WebSocket-нагрузкой:**`pz03_process_obs.json` — снятие `WorkingSetMB`, `PrivateMB`, `Handles`, `Threads`, `TCP`-сокетов в покое, при активном стриминге 20 Гц (`66` кадров + `TOGGLE_RCP`) и после отключения клиента.
 3. **Динамическая диагностика памяти V8:**`node --expose-gc --trace-warnings` — 5 000 последовательных шагов `ReactorEngine.step(0.05, inp)` с принудительным `global.gc()` до и после серии и проверкой `process.getActiveResourcesInfo()`.

---

## 2. Эталонные результаты и сравнение с критериями (`NFR-SRV-02`)

|Метрика |Источник данных |Критерий (`NFR-SRV-02`) |Фактический результат |Статус |
|---|---|---|---|---|
|Время 1 000 шагов ядра (основной поток) |`pz04_candidate.json` |$\le 15$ мс/шаг (бюджет `50` мс) |Медиана `5.30` мс / 1000 шагов (**`0.0053` мс/шаг**), min `5.23` мс, max `13.06` мс | **PASS**(запас > 2800×) |
|Сравнение с выносом в `worker_threads` |`pz04_candidate.json` |Проверка гипотезы `ADR-002` |Медиана `88.12` мс / 1000 шагов (**замедление в `16.64×`**); `qBase === qWork === 3198.0979` МВт | **PASS**(`ADR-002` подтверждён) |
|Память процесса ОС (`WorkingSetMB`) |`pz03_process_obs.json` |Отсутствие утечек после отключения клиента |Покой: `30.96` МБ → Нагрузка 20 Гц: `33.05` МБ → После отключения: **`30.73` МБ**| **PASS**|
|Дескрипторы ОС (`Handles`) и TCP-сокеты |`pz03_process_obs.json` |Возврат ресурсов после отключения клиента |`188` → `189` (+1 TCP-клиент) → **`188`**(клиентский сокет закрыт) | **PASS**|
|Управляемая куча V8 (`heapUsed`, 5000 шагов) |`--expose-gc --trace-warnings` |Отсутствие линейного роста и висячих ресурсов |`3 198 352` Б → `3 587 800` Б (`+380.32` КБ на 5000 шагов); `resBefore: []`, `resAfter: []`, `0` warnings | **PASS**|

---

## 3. Воспроизведение замеров

```powershell
cd VVER_1200_Sim_Server
npm run build

# 1. Замер времени шага (основной поток vs worker_threads)
node src/experiments/pz04-candidate-bench.mjs

# 2. Динамическая диагностика кучи V8 и активных ресурсов (5000 шагов)
node --expose-gc --trace-warnings -e "const { ReactorEngine } = require('./dist/simulation/reactor-engine.js'); const e = new ReactorEngine(); const inp = e.getState().inputs; global.gc(); const heapBefore = process.memoryUsage().heapUsed; const resBefore = process.getActiveResourcesInfo(); for (let i = 0; i < 5000; i++) e.step(0.05, inp); global.gc(); const heapAfter = process.memoryUsage().heapUsed; const resAfter = process.getActiveResourcesInfo(); console.log(JSON.stringify({ heapBefore, heapAfter, deltaKB: +((heapAfter -heapBefore) / 1024).toFixed(2), resBefore, resAfter }));"
```

> **Примечание по CI:**блокирующий порог времени шага в облачном CI не выставлен, так как раннеры GitHub Actions имеют переменный CPU-джиттер; вместо этого эталонные замеры фиксируются в репозитории и проверяются в расширенном контуре перед выпуском (`ADR-006`).
