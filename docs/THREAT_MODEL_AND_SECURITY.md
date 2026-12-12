# Модель угроз и меры безопасности (Threat Model & Security)

> **Документ**: Описание и верификация защитной меры клиентского слоя веб-интеграции  
> **Выпуск**: `v1.0`  
> **Область**: `power-unit-operator-simulator/src/services/simulatorService.js`

---

## 1. Обзор поверхности атаки клиентского сетевого слоя

Клиент пульта экзаменатора принимает поток JSON-сообщений `TELEMETRY` по WebSocket (`ws://localhost:3000` или `REACT_APP_SIM_WS_URL`) с частотой до 20 Гц и нормализует их для отображения в React UI.

### Идентифицированная угроза / дефект (`DEF-1`)

- **ID меры**: `DEF-1`
- **Класс риска**: Отказ в обслуживании на стороне клиента (Client-side DoS / UI crash) при получении неполных, повреждённых или нетипизированных полей телеметрии (`undefined`, `null`, `NaN`, `Infinity`, некорректный JSON, не-массив `rcpStates`).
- **Проявление до внедрения меры** (зафиксировано в `reports/experiments/pz04_real_faults.json`, сценарий `o2`):
  вызов `.toFixed()` на `undefined` поле приводил к необработанному исключению `TypeError: Cannot read properties of undefined (reading 'toFixed')` и остановке обновления пульта.

---

## 2. Реализованная защитная мера `DEF-1`

В модуле `power-unit-operator-simulator/src/services/simulatorService.js` внедрены:

1. **Проверка структуры входного пакета**:
   - Парсинг WebSocket-сообщения обёрнут в `try / catch`; невалидный JSON логируется и отклоняется без остановки цикла обработки.
   - В `_handleTelemetry(data)` выполняется проверка `if (!data || typeof data !== 'object') return;` — примитивы и `null` отклоняются без уведомления подписчиков UI.
2. **Санитизация всех числовых полей** (`safeNumber`, `safeFixed`, `safeRound`):
   - Каждое числовое поле проверяется через `typeof value === 'number' && Number.isFinite(value)`.
   - При получении `undefined`, `null`, `NaN`, `Infinity`, `-Infinity` или строки подставляется безопасное конечное значение по умолчанию (`0`, для частоты сети `freq` — `50`).
3. **Валидация составных полей**:
   - `rcpStates`: принимается только массив длины 4 с приведением элементов к `Boolean`, иначе используется безопасное значение `[true, true, true, true]`.
   - `lamps` и `diagnostics`: проверяются на `typeof === 'object'`, иначе подставляется `{}`.
4. **Ограничение диапазона исходящих команд** (`setRodTarget`, `setPzrHeaters`, `setPzrSpray`):
   - Числовые аргументы ограничиваются допустимыми физическими диапазонами контракта (`0.0..1.0`, `0.0..2.52`) с проверкой `Number.isFinite`.

---

## 3. Проверка меры `DEF-1`: разрешённый и отклоняемые сценарии

### Воспроизводимость проверки

```powershell
node reports/experiments/run_def1_verification.mjs
```

Дополнительно мера покрыта модульными тестами Jest:
```powershell
cd power-unit-operator-simulator
npm test -- --watchAll=false src/services/__tests__/simulatorService.test.js
```

### Результаты верификации (`reports/experiments/def1_verification_results.json`)

| ID сценария | Тип | Входные данные | Ожидаемое поведение | Фактический результат | Статус |
|---|---|---|---|---|---|
| `DEF-1-ALLOW-01` | Разрешённый (`ALLOWED`) | Полный валидный пакет `TELEMETRY` (`powerPct: 100`, `pPrimMPa: 16.2`, `electricMW: 1185.7`, `rodPosActual: 0.7`) | Пакет нормализуется и передаётся подписчикам UI без искажений | `threw: false`, `power: 100`, `primaryPressure: 16.2`, `electric: 1186`, `rodPosActual: 70` | PASS |
| `DEF-1-REJECT-01` | Отклоняемый (`REJECTED_MALFORMED_FIELDS`) | Пакет `TELEMETRY` с `undefined`, `null`, `NaN`, `+Infinity`, `-Infinity`, строкой вместо числа и строкой вместо `rcpStates` | Отсутствие `TypeError`, замена битых полей конечными безопасными значениями | `threw: false`, все поля `Number.isFinite === true`, `fallbackPower: 0`, `fallbackFreq: 50`, `fallbackRcpStates: [true, true, true, true]` | PASS |
| `DEF-1-REJECT-02` | Отклоняемый (`REJECTED_NON_OBJECT`) | Вызов `_handleTelemetry(null)`, `_handleTelemetry('raw-string')`, `_handleTelemetry(42)` | Пакеты отклоняются без исключений, слушатели UI не вызываются | `threw: false`, `notifications: 0` | PASS |
| `DEF-1-REJECT-03` | Отклоняемый (`REJECTED_INVALID_JSON`) | Обрезанный JSON `'{"type":"TELEMETRY","powerPct":'` в обработчике `onmessage` | `SyntaxError` перехватывается, соединение не падает, слушатели UI не вызываются | `threw: false`, `loggedError: true`, `notifications: 0` | PASS |

---

## 4. Артефакты проверки

- Скрипт верификации `DEF-1`: `reports/experiments/run_def1_verification.mjs`
- Подтверждённый протокол результатов: `reports/experiments/def1_verification_results.json`
- Модульные тесты Jest: `power-unit-operator-simulator/src/services/__tests__/simulatorService.test.js`
- Исторический протокол воспроизведения дефекта до исправления: `reports/experiments/pz04_real_faults.json`
