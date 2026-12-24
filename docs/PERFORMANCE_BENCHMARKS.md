# Эксплуатационные измерения и эталонный прогон (`VVER_1200_Sim_Server` и `power-unit-operator-simulator`)

> **Авторы и участки:** Миусский Е. А. (`GameCharge`, `VVER_1200_Sim_Server`), Яриш А. Д. (веб-интерфейс БЩУ, `power-unit-operator-simulator`)  
> **Исходные данные в репозитории:** `VVER_1200_Sim_Server/src/experiments/results/*.json`, `reports/experiments/ui_perf_20hz.json`  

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

---

## 4. Замер нагрузки CPU браузера и FPS рендера (`power-unit-operator-simulator`, Chrome DevTools Performance)

### 4.1. Условия стенда и методика замера

- **Окружение:** ОС `Windows_NT 10.0.26300 (x64)`, CPU `13th Gen Intel(R) Core(TM) i9-13900H` (20 логических ядер), Node.js `v24.20.0`, браузер `Chrome/158.0.8127.108` (`1440x900`).
- **Конфигурация стенда:** production-сборка `power-unit-operator-simulator/build/` раздаётся на `http://127.0.0.1:3001`, подключена по WebSocket (`ws://127.0.0.1:3000`) к живому серверу `VVER_1200_Sim_Server/dist/server.js` (целевой шаг телеметрии `50` мс / `20 Гц`, клиентский троттлинг React `70` мс).
- **Тестируемый экран:** раздел **«Мониторинг»** (`LiveMonitorPage`: интерактивная мнемосхема `PlantMimic`, 6 карточек `TelemetryCard`, табло сигнализаций БЩУ `AnnunciatorPanel` и хост `AZConfirmModal`).
- **Инструмент и протокол замера:** автоматизированный сбор метрик **Chrome DevTools Protocol (`Performance.getMetrics`)** + **`requestAnimationFrame`** + **`PerformanceObserver('longtask')`** (`reports/experiments/run_ui_perf_20hz.mjs`, исходные данные в `reports/experiments/ui_perf_20hz.json`):
  1. Прогрев `2` с после подключения к модели (`МОДЕЛЬ ПОДКЛЮЧЕНА`).
  2. `3` последовательные серии по `10` с в стационарном номинальном режиме (`100%`, `nominal_run_1`..`nominal_run_3`).
  3. `1` аварийная серия `10` с после ввода возмущения `POST /api/command` `{ "action": "TOGGLE_RCP", "index": 1, "value": false }` (`Отключение ГЦН-2`, `fault_rcp2_trip_run`) с активной индикацией лампы БЩУ на `AnnunciatorPanel` и переключением `ГЦН-2` на `PlantMimic`.

### 4.2. Сводные результаты и сравнение с критериями (`NFR-UI-01`, порог `CPU <= 25%`)

| Метрика (Chrome DevTools Performance) | Источник данных | Критерий (`NFR-UI-01`) | Номинал (3 серии по 10 с) | Авария ГЦН-2 (10 с) | Статус |
|---|---|---|---:|---:|:---:|
| Нагрузка CPU главного потока (`TaskDuration / elapsed`) | `ui_perf_20hz.json` | $\le 25\%$ | Медиана **`7.10%`** (min `6.19%`, max `7.31%`) | **`7.85%`** | **PASS** (запас > 3.1x) |
| Доля исполнения JavaScript (`ScriptDuration / elapsed`) | `ui_perf_20hz.json` | Информативно | `0.75%` – `0.84%` | `0.84%` | **PASS** |
| Доля расчёта стилей и компоновки (`Layout + RecalcStyle`) | `ui_perf_20hz.json` | Информативно | `1.23%` – `1.65%` | `2.36%` | **PASS** |
| Частота кадров рендера (`requestAnimationFrame` FPS) | `ui_perf_20hz.json` | $\ge 30$ FPS (цель `60` FPS) | Медиана **`60.04` FPS** (min `60.04` FPS) | **`60.02` FPS** | **PASS** |
| Время кадра (медиана / `p95` / `max`) | `ui_perf_20hz.json` | Стабильный такт `16.7` мс | `16.7` / `16.9` / `20.5` мс | `16.7` / `16.8` / `17.2` мс | **PASS** |
| Просадки кадров (`> 33.3` мс) и Long Tasks (`> 50` мс) | `ui_perf_20hz.json` | `0` критических зависаний | `0` кадров / `0` Long Tasks | `0` кадров / `0` Long Tasks | **PASS** |
| Управляемая куча JS браузера (`JSHeapUsedSize`) | `ui_perf_20hz.json` | Отсутствие утечек памяти | `3.13` -> `2.99` МБ (GC освобождает кучу) | `3.10` -> `2.96` МБ (`-143.76` КБ) | **PASS** |

> **Примечание о фактической частоте WebSocket на Windows:** сервер `VVER_1200_Sim_Server` планирует рассылку через `setInterval(..., 50)` (целевые `20 Гц`). Из-за шага системного таймера ОС Windows (`15.6` мс) интервал округляется до `~56` мс, что дало `175–179` пакетов `TELEMETRY` за `10` с (`17.48–17.88` Гц). При этом все пакеты приняты без потерь, а клиентский троттлинг `70` мс стабильно удерживал нагрузку CPU браузера ниже `8%` при `60` FPS.

### 4.3. Исходные данные по сериям прогона (`reports/experiments/ui_perf_20hz.json`)

| Серия | Длительность, с | Пакетов WS (`Гц`) | Активных ламп БЩУ | CPU гл. потока, % | JS / Layout+Style, % | FPS (p95 / max, мс) | Long Tasks | JS Heap (после), МБ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `nominal_run_1` | `10.013` | `179` (`17.88`) | `0` | `7.31` | `0.84` / `1.65` | `60.04` (`16.9` / `17.3`) | `0` | `3.42` |
| `nominal_run_2` | `10.010` | `175` (`17.48`) | `0` | `7.10` | `0.79` / `1.42` | `60.05` (`16.9` / `20.5`) | `0` | `3.47` |
| `nominal_run_3` | `10.012` | `178` (`17.78`) | `0` | `6.19` | `0.75` / `1.23` | `60.04` (`16.9` / `17.9`) | `0` | `2.99` |
| `fault_rcp2_trip_run` | `10.016` | `179` (`17.87`) | `1` | `7.85` | `0.84` / `2.36` | `60.02` (`16.8` / `17.2`) | `0` | `2.96` |

### 4.4. Воспроизведение замера веб-интерфейса

```powershell
# 1. Собрать сервер и production-пакет веб-пульта
cd VVER_1200_Sim_Server
npm run build
cd ..\power-unit-operator-simulator
npm run build

# 2. Запустить автоматизированный замер Chrome DevTools Protocol (сохраняет reports/experiments/ui_perf_20hz.json)
cd ..
node reports/experiments/run_ui_perf_20hz.mjs
```

Для визуальной проверки профиля в графическом окне Chrome: запустить `node VVER_1200_Sim_Server/dist/server.js` и `npx serve -s power-unit-operator-simulator/build -l 3001`, открыть `http://localhost:3001` -> раздел **«Мониторинг»**, открыть **Chrome DevTools -> Performance**, записать `10` секунд профиля и убедиться в отсутствии красных полос Long Tasks и сохранении `~60` FPS.
