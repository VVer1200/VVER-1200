// Назначение файла: Главная страница — цифровой двойник ВВЭР-1200 с выверенными отступами, точными шкалами и инспектором оборудования.
import React, { useMemo, useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import EventRow from '../components/EventRow';
import DigitalTwinStage, { buildPlantNodes } from '../components/DigitalTwinStage';
import UiIcon from '../components/UiIcon';
import { formatTime } from '../utils/formatters';

function clampPct(val, min, max) {
  return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
}

export default function DashboardPage({
  session,
  operator,
  scenario,
  journal,
  telemetry,
  setPage,
  connectionStatus = 'disconnected'
}) {
  const [selectedNodeId, setSelectedNodeId] = useState('reactor');

  const nodes = useMemo(() => buildPlantNodes(telemetry), [telemetry]);
  const selectedNode = nodes[selectedNodeId] || nodes.reactor;

  const power = Number(telemetry.power) || 0;
  const p1 = Number(telemetry.primaryPressure) || 16.2;
  const tOut = Number(telemetry.outletTemp) || 328.9;
  const tIn = Number(telemetry.inletTemp) || 298.2;
  const sgLevel = Number(telemetry.sgLevel) || 2.4;
  const p2 = Number(telemetry.secondaryPressure) || 7.0;
  const flow = Number(telemetry.flowPrimKgS) || 17600;
  const pzrLevel = Number(telemetry.levelPzrM) || 8.52;
  const electric = Number(telemetry.electric) || 0;
  const freqNum = Number(telemetry.freq) || 50.0;
  const freqFormatted =
    typeof telemetry.freq === 'number' ? telemetry.freq.toFixed(2) : telemetry.freq || '50.00';

  const isOnline = connectionStatus === 'connected' && Boolean(telemetry.isRealData);
  const powerState = telemetry.scramActive ? 'danger' : power < 95 ? 'warning' : 'ok';
  const rcpStates = Array.isArray(telemetry.rcpStates)
    ? telemetry.rcpStates
    : [true, true, true, true];

  // Круговой индикатор тепловой мощности (0..105% Nном, увеличенный радиус с запасом воздуха вокруг 100.0)
  const arcRadius = 74;
  const arcCirc = 2 * Math.PI * arcRadius;
  const arcSpan = arcCirc * 0.72;
  const powerFill = (Math.max(0, Math.min(105, power)) / 105) * arcSpan;

  // Все шкалы и допустимые диапазоны строго привязаны к реальным порогам учебной модели
  const leftGauges = [
    {
      label: 'Давление I контура',
      value: p1.toFixed(2),
      unit: 'МПа',
      range: 'Допуск: 15.5–16.6 МПа',
      pct: clampPct(p1, 14.0, 18.0),
      okStart: clampPct(15.5, 14.0, 18.0),
      okEnd: clampPct(16.6, 14.0, 18.0),
      state: p1 > 16.6 || p1 < 15.0 ? 'warning' : 'ok'
    },
    {
      label: 'Температура на выходе АЗ',
      value: tOut.toFixed(1),
      unit: '°C',
      range: 'Предел: до 335 °C',
      pct: clampPct(tOut, 280, 345),
      okStart: clampPct(295, 280, 345),
      okEnd: clampPct(330, 280, 345),
      state: tOut > 330 ? 'warning' : 'ok'
    },
    {
      label: 'Уровень в парогенераторе',
      value: sgLevel.toFixed(2),
      unit: 'м',
      range: 'Допуск: 2.20–2.60 м',
      pct: clampPct(sgLevel, 1.8, 3.0),
      okStart: clampPct(2.2, 1.8, 3.0),
      okEnd: clampPct(2.6, 1.8, 3.0),
      state: sgLevel < 2.2 || sgLevel > 2.6 ? 'warning' : 'ok'
    },
    {
      label: 'Электрическая мощность',
      value: `${electric}`,
      unit: 'МВт',
      range: telemetry.gridBreakerClosed !== false ? 'Генератор синхронизирован с сетью' : 'Выключатель разомкнут',
      pct: clampPct(electric, 0, 1200),
      okStart: null,
      okEnd: null,
      state: telemetry.gridBreakerClosed === false ? 'danger' : 'ok'
    },
    {
      label: 'Частота энергосистемы',
      value: freqFormatted,
      unit: 'Гц',
      range: 'Номинал: 50.00 Гц',
      pct: clampPct(freqNum, 49.0, 51.0),
      okStart: clampPct(49.8, 49.0, 51.0),
      okEnd: clampPct(50.2, 49.0, 51.0),
      state: 'ok'
    }
  ];

  const bottomCircuitBars = [
    {
      label: 'Подогрев теплоносителя ΔT',
      val: `${(tOut - tIn).toFixed(1)} °C`,
      sub: `Вход ${tIn.toFixed(1)} °C · Выход ${tOut.toFixed(1)} °C`,
      pct: clampPct(tOut - tIn, 0, 40)
    },
    {
      label: 'Расход I контура',
      val: `${flow.toFixed(0)} кг/с`,
      sub: `ГЦН в работе: ${rcpStates.filter(Boolean).length} из 4`,
      pct: clampPct(flow, 0, 18000)
    },
    {
      label: 'Уровень в КД',
      val: `${pzrLevel.toFixed(2)} м`,
      sub: `Давление I контура ${p1.toFixed(2)} МПа`,
      pct: clampPct(pzrLevel, 4.0, 11.5)
    },
    {
      label: 'Давление пара II контура',
      val: `${p2.toFixed(2)} МПа`,
      sub: `Обороты турбины ${telemetry.rpm || 3000} об/мин`,
      pct: clampPct(p2, 4.0, 8.5)
    }
  ];

  return (
    <div className="twin-dashboard">
      <div className="twin-cockpit-grid">
        {/* Левая панель: вертикальная композиция (Заголовок → Статус → Круговой индикатор → 3200 МВт → Параметры) */}
        <aside className="surface-panel twin-wing-left" aria-label="Ключевые показатели энергоблока">
          <div className="power-panel-head">
            <h2 className="surface-panel-title">Текущее состояние энергоблока</h2>
            <StatusBadge type={powerState}>
              {telemetry.scramActive
                ? 'АЗ-1 активна'
                : power < 95
                  ? 'Снижение мощности'
                  : 'Номинальный режим'}
            </StatusBadge>
          </div>

          <div className="twin-arc-vertical">
            <div className="twin-arc-svg-wrap">
              <svg viewBox="0 0 184 162" className="twin-arc-svg" aria-hidden="true">
                <defs>
                  <linearGradient id="powerArcGrad" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="#258bff" />
                    <stop offset="55%" stopColor="#38c8ff" />
                    <stop offset="100%" stopColor="#49dfdf" />
                  </linearGradient>
                </defs>
                <circle
                  cx="92"
                  cy="88"
                  r={arcRadius}
                  fill="none"
                  stroke="rgba(145, 169, 195, 0.16)"
                  strokeWidth="9"
                  strokeDasharray={`${arcSpan} ${arcCirc}`}
                  strokeLinecap="round"
                  transform="rotate(140 92 88)"
                />
                <circle
                  cx="92"
                  cy="88"
                  r={arcRadius}
                  fill="none"
                  stroke={
                    powerState === 'danger'
                      ? '#f04b5a'
                      : powerState === 'warning'
                        ? '#eab308'
                        : 'url(#powerArcGrad)'
                  }
                  strokeWidth="9"
                  strokeDasharray={`${powerFill} ${arcCirc}`}
                  strokeLinecap="round"
                  transform="rotate(140 92 88)"
                  style={{ transition: 'stroke-dasharray 240ms ease' }}
                />
              </svg>
              <div className="twin-arc-readout">
                <strong className={`tabular ${powerState}`}>{power.toFixed(1)}</strong>
                <span>% Nном</span>
              </div>
            </div>

            <div className="twin-arc-caption">
              <div className="twin-arc-mw">
                <b className="mono">{Number(telemetry.powerMW || 3200).toFixed(0)}</b>
                <small>МВт</small>
              </div>
              <span className="twin-arc-sub">Тепловая мощность</span>
            </div>
          </div>

          <div className="twin-gauge-list">
            {leftGauges.map((g) => (
              <div className="twin-gauge-item" key={g.label}>
                <div className="twin-gauge-top">
                  <span className="twin-gauge-label">{g.label}</span>
                  <span className="twin-gauge-val tabular">
                    <strong className="mono">{g.value}</strong>
                    <small>{g.unit}</small>
                  </span>
                </div>
                <div className="twin-gauge-track">
                  {g.okStart !== null && g.okEnd !== null && (
                    <span
                      className="twin-gauge-safe-zone"
                      style={{
                        left: `${g.okStart}%`,
                        width: `${Math.max(4, g.okEnd - g.okStart)}%`
                      }}
                    />
                  )}
                  <span
                    className={`twin-gauge-fill ${g.state}`}
                    style={{ width: `${g.pct}%` }}
                  />
                </div>
                <span className="twin-gauge-range">{g.range}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* Центральная объёмная визуализация (главный объект, избирательные HUD-уголки только здесь) */}
        <section className="twin-center-stage" aria-label="Объёмная модель энергоблока ВВЭР-1200">
          <DigitalTwinStage
            telemetry={telemetry}
            nodes={nodes}
            selectedId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        </section>

        {/* Правая колонка: Инспектор оборудования (5-уровневая иерархия) + Активная учебная смена */}
        <aside className="twin-wing-right">
          <div className="surface-panel twin-inspector-panel">
            <div className="surface-panel-head">
              <span className="surface-panel-title">Инспектор оборудования</span>
              <StatusBadge type={selectedNode.state}>
                {selectedNode.state === 'danger'
                  ? 'Авария'
                  : selectedNode.state === 'warning'
                    ? 'Внимание'
                    : 'Штатно'}
              </StatusBadge>
            </div>

            <div className="twin-inspector-body" key={selectedNode.id}>
              {/* 1. Название оборудования и контур */}
              <div className="twin-inspector-heading">
                <span className="twin-inspector-circuit">{selectedNode.circuit}</span>
                <h3>{selectedNode.title}</h3>
              </div>

              {/* 2–3. Главный числовой показатель + единица измерения */}
              <div className="twin-inspector-hero-row">
                <strong className="mono">{selectedNode.value}</strong>
                <span>{selectedNode.unit}</span>
              </div>

              <p className="twin-inspector-desc">{selectedNode.desc}</p>

              {/* 4. Дополнительные характеристики */}
              <dl className="twin-inspector-kv">
                {selectedNode.metrics.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd className="mono">{v}</dd>
                  </div>
                ))}
              </dl>

              {/* 5. Связанные элементы — карточки 4 ГЦН в сетке 2×2 */}
              <div className="twin-rcp-block">
                <span className="twin-rcp-heading">Главные циркуляционные насосы</span>
                <div className="twin-rcp-grid-2x2" aria-label="Состояние четырёх ГЦН">
                  {rcpStates.map((running, idx) => (
                    <button
                      type="button"
                      className={`twin-rcp-card ${running ? 'on' : 'off'} ${selectedNodeId === 'rcp' ? 'focused' : ''}`}
                      key={`rcp-${idx + 1}`}
                      onClick={() => setSelectedNodeId('rcp')}
                    >
                      <span className="twin-rcp-card-icon">
                        <UiIcon name="pump" size={16} />
                      </span>
                      <span className="twin-rcp-card-copy">
                        <span className="mono">ГЦН-{idx + 1}</span>
                        <i>{running ? 'В работе' : 'Откл.'}</i>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="surface-panel twin-shift-panel">
            <div className="surface-panel-head">
              <span className="surface-panel-title">Активная учебная смена</span>
              <StatusBadge type={session.active ? 'live' : 'neutral'}>
                {session.active ? formatTime(session.elapsed) : 'Пауза'}
              </StatusBadge>
            </div>

            <div className="twin-shift-body">
              <dl className="twin-shift-kv">
                <div>
                  <dt>Оператор</dt>
                  <dd>{operator.name}</dd>
                </div>
                <div>
                  <dt>Режим и группа</dt>
                  <dd>
                    {session.mode} · {operator.group}
                  </dd>
                </div>
                <div>
                  <dt>Сценарий</dt>
                  <dd>
                    {scenario.short} ({session.difficulty})
                  </dd>
                </div>
                <div>
                  <dt>Источник данных</dt>
                  <dd>{isOnline ? 'Телеметрия 20 Гц' : 'Опорный профиль'}</dd>
                </div>
              </dl>

              <div className="twin-shift-actions">
                <button type="button" className="btn btn-primary btn-wide" onClick={() => setPage('live')}>
                  <UiIcon name="activity" size={16} />
                  Открыть мониторинг
                </button>
                <button type="button" className="btn btn-secondary btn-wide" onClick={() => setPage('create')}>
                  <UiIcon name="plus" size={16} />
                  Новая сессия
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Нижняя полоса: параметры контуров + последние события */}
      <section className="twin-bottom-dock">
        <div className="surface-panel twin-circuit-dock">
          <div className="surface-panel-head">
            <span className="surface-panel-title">Параметры технологических контуров</span>
            <span className="twin-dock-sub">I и II контуры ВВЭР-1200</span>
          </div>
          <div className="twin-circuit-bars">
            {bottomCircuitBars.map((item) => (
              <div className="twin-cbar" key={item.label}>
                <div className="twin-cbar-head">
                  <span>{item.label}</span>
                  <strong className="mono">{item.val}</strong>
                </div>
                <div className="twin-cbar-track">
                  <span className="twin-cbar-fill" style={{ width: `${item.pct}%` }} />
                </div>
                <small>{item.sub}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-panel twin-events-dock">
          <div className="surface-panel-head">
            <span className="surface-panel-title">Последние события смены</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPage('journal')}>
              Все события ({journal.length})
              <UiIcon name="arrowUpRight" size={14} />
            </button>
          </div>
          <div className="twin-events-list">
            {journal.length > 0 ? (
              journal
                .slice(-3)
                .reverse()
                .map((event, idx) => <EventRow event={event} key={`${event.time}-${idx}`} />)
            ) : (
              <div className="empty-state">Событий в текущей учебной сессии пока нет.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
