# Качество, трассировка тестов и реестр рисков (Quality & Risks)

> **Документ**: Матрица трассировки тестов, метрики качества и риски сетевого слоя веб-интеграции  
> **Выпуск**: `v1.0`  
> **Участок**: Веб-интеграция (`simulatorService.js`, синхронизация Веб <-> Сервер <-> Unity)

---

## 1. Трассировка тестов интеграции

| ID проверки | Проверяемое требование / свойство | Расположение теста / скрипта | Тип проверки | Статус |
|---|---|---|---|---|
| `INT-T01` | Контракт исходящих команд (`TOGGLE_RCP`, `SET_ROD_TARGET`, `SET_PZR_*`, `TRIP_AZ`, `RESET`) | `power-unit-operator-simulator/src/services/__tests__/simulatorService.test.js` | Unit (Jest) | PASS |
| `INT-T02` | Защита `DEF-1` от `undefined`, `null`, `NaN`, `Infinity` и невалидного JSON | `power-unit-operator-simulator/src/services/__tests__/simulatorService.test.js`, `reports/experiments/run_def1_verification.mjs` | Unit + Verification | PASS |
| `INT-T03` | Автопереподключение после перезапуска сервера без сброса `lastTelemetry` и мгновенная доставка первого пакета | `power-unit-operator-simulator/src/services/__tests__/simulatorService.test.js` | Unit (Jest) | PASS |
| `INT-T04` | Отсутствие «зомби»-переподключений после явного `disconnect()` | `power-unit-operator-simulator/src/services/__tests__/simulatorService.test.js` | Unit (Jest) | PASS |
| `INT-T05` | Задержка обработки телеметрии `<= 15 мс` и троттлинг ~70 мс при потоке 20 Гц | `reports/experiments/run_telemetry_benchmark.mjs` (`reports/experiments/telemetry_benchmark_raw.json`) | Live Benchmark | PASS |
| `INT-T06` | Серверная валидация команд (`DEF-SRV-1`) и защит БЩУ | `VVER_1200_Sim_Server/src/validation/command-faults.test.ts`, `protection-subsystem.test.ts` | Unit (Node test) | PASS |
| `INT-T07` | Сборка клиентского SPA и серверного TypeScript без ошибок | `npm run build` (frontend + backend), `npm run typecheck` | Build / CI | PASS |

---

## 2. Метрики участка веб-интеграции

### 2.1. Эксплуатационные метрики (`reports/experiments/telemetry_benchmark_raw.json`)

| Метрика | Значение | Целевой ориентир |
|---|---:|---:|
| Задержка обработки кадра `p95` | `0.0704 мс` | `<= 15.0 мс` |
| Задержка обработки кадра `max` | `0.3512 мс` | `<= 15.0 мс` |
| Сокращение числа перерисовок UI за счёт троттлинга `70 мс` | `50.00%` | `>= 40%` |
| Потери аварийных сигналов `onAlarm` при троттлинге | `0` | `0` |
| Интервал автопереподключения WebSocket | `2000 мс` | `<= 3000 мс` |

### 2.2. Метрики сложности кода (`reports/experiments/pz0302_real_metrics.json`)

| Фрагмент | Цикломатическая сложность (McCabe `CC`) | Объём Холстеда (`V`) | Сложность Холстеда (`D`) | Трудоёмкость (`E`) |
|---|---:|---:|---:|---:|
| Фрагмент 1 (обработка и нормализация) | `11` | `1445.9` | `25.78` | `37 277.4` |
| Фрагмент 2 (управление соединением и командами) | `24` | `2304.6` | `43.82` | `100 983.7` |

---

## 3. Реестр рисков сетевого слоя

| ID риска | Описание риска | Вероятность | Влияние | Мера снижения (митигация) | Статус контроля |
|---|---|---|---|---|---|
| `R-NET-01` | Падение UI при получении неполного или повреждённого пакета `TELEMETRY` (`undefined` / `NaN`) | Средняя | Высокое | Внедрена защитная мера `DEF-1` (`safeNumber`/`safeFixed`/`safeRound` + валидация `rcpStates` и JSON) | Закрыт (подтверждено `run_def1_verification.mjs`) |
| `R-NET-02` | Разрыв связи при перезапуске сервера симуляции во время открытой вкладки пульта | Средняя | Высокое | Автопереподключение каждые 2 с (`_scheduleReconnect`), сохранение `lastTelemetry`, сброс `lastUpdateTimestamp` на `onopen`, отображение реального `connectionStatus` в UI | Закрыт (подтверждено тестами) |
| `R-NET-03` | Перегрузка браузера при частоте потока 20 Гц и сложной мнемосхеме | Средняя | Среднее | Троттлинг уведомлений React UI `70 мс` (снижение вызовов на 50%) при сохранении мгновенной проверки `lamps` | Контролируется (`telemetry_benchmark_raw.json`) |
| `R-NET-04` | Рассинхронизация контракта команд/полей между Веб, Сервером и Unity | Средняя | Высокое | Единый контракт `docs/API_AND_PROTOCOLS.md`, актуализированный `DATA_DICTIONARY_VVER1200.txt`, добавлен `GET /api/telemetry` и алиас `SCRAM` на сервере | Контролируется (покрыто `INT-T01`) |
| `R-NET-05` | Гранулярность таймера `setInterval(50)` на Windows (~63 мс вместо ровно 50 мс) | Высокая | Низкое | Допустимо для учебного стенда; физический шаг `DT = 0.05 с` фиксирован в модели, клиент отображает фактическую телеметрию | Принято, под наблюдением |
