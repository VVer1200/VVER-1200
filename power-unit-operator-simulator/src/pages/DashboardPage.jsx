// Назначение файла: Эталонное инженерное рабочее пространство энергоблока ВВЭР-1200 (открытая архитектура без коробок).
import React from 'react';
import StatusBadge from '../components/StatusBadge';
import EventRow from '../components/EventRow';
import PlantMimic from '../components/PlantMimic';
import UiIcon from '../components/UiIcon';
import { formatTime } from '../utils/formatters';

export default function DashboardPage({
  session,
  operator,
  scenario,
  journal,
  telemetry,
  setPage,
  connectionStatus = 'disconnected'
}) {
  const freqFormatted =
    typeof telemetry.freq === 'number' ? telemetry.freq.toFixed(2) : telemetry.freq || '50.00';
  const power = Number(telemetry.power) || 0;
  const isOnline = connectionStatus === 'connected' && Boolean(telemetry.isRealData);
  const powerState = telemetry.scramActive ? 'danger' : power < 95 ? 'warning' : 'normal';

  const readings = [
    [
      'Давление I к.',
      telemetry.primaryPressure,
      'МПа',
      '15.5–16.6',
      telemetry.primaryPressure > 16.6 || telemetry.primaryPressure < 15 ? 'warning' : 'normal'
    ],
    [
      'T выхода АЗ',
      telemetry.outletTemp,
      '°C',
      'до 335 °C',
      telemetry.outletTemp > 330 ? 'warning' : 'normal'
    ],
    [
      'Уровень ПГ',
      telemetry.sgLevel,
      'м',
      '2.2–2.6 м',
      telemetry.sgLevel < 2.2 || telemetry.sgLevel > 2.6 ? 'warning' : 'normal'
    ],
    [
      'Эл. мощность',
      telemetry.electric,
      'МВт',
      telemetry.gridBreakerClosed ? 'В сети' : 'Отключён',
      !telemetry.gridBreakerClosed ? 'danger' : 'normal'
    ],
    ['Частота', freqFormatted, 'Гц', '50.00 Гц', 'normal']
  ];

  return (
    <div className="dashboard-editorial">
      {/* Открытая верхняя полоса состояния энергоблока (2 чистых уровня без зажатых колонок) */}
      <section className="hero-telemetry-band" aria-label="Ключевые показатели энергоблока">
        <div className="hero-band-top">
          <div className="hero-power-block">
            <div className="hero-power-top">
              <h2>Текущее состояние энергоблока</h2>
              <StatusBadge type={telemetry.scramActive ? 'danger' : power < 95 ? 'warning' : 'ok'}>
                {telemetry.scramActive
                  ? 'АЗ-1 активна'
                  : power < 95
                    ? 'Снижение мощности'
                    : 'Номинальный режим'}
              </StatusBadge>
            </div>
            <div className="hero-power-figure">
              <span className={`hero-power-num tabular ${powerState}`}>{power.toFixed(1)}</span>
              <span className="hero-power-unit">% Nном</span>
              <span className="hero-power-mw tabular">· {telemetry.powerMW} МВт тепловой</span>
            </div>
          </div>

          <div className="hero-band-actions">
            <button type="button" className="btn btn-primary" onClick={() => setPage('live')}>
              <UiIcon name="activity" size={16} />
              Открыть мониторинг
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setPage('create')}>
              <UiIcon name="plus" size={16} />
              Новая сессия
            </button>
          </div>
        </div>

        <div className="hero-channels-inline">
          {readings.map(([label, value, unit, range, state]) => (
            <div className="hero-channel" key={label}>
              <div className="hero-channel-head">
                <span>{label}</span>
                <span className={`telemetry-state-dot ${state}`} />
              </div>
              <div className="hero-channel-val tabular">
                <strong>{value}</strong>
                <small>{unit}</small>
              </div>
              <span className="hero-channel-range">{range}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Главный визуальный объект: открытое инженерное пространство цифрового двойника */}
      <section className="hero-twin-section" aria-label="Интерактивная технологическая схема ВВЭР-1200">
        <PlantMimic telemetry={telemetry} />
      </section>

      {/* Открытая нижняя двухзонная полоса (разделена осями, без коробок) */}
      <section className="dashboard-horizon">
        <div className="horizon-shift">
          <div className="horizon-head">
            <h3>Активная учебная смена</h3>
            <StatusBadge type={session.active ? 'live' : 'neutral'}>
              {session.active ? 'Идёт сессия' : 'Завершена'}
            </StatusBadge>
          </div>
          <dl className="shift-ledger">
            <div>
              <dt>Оператор</dt>
              <dd>{operator.name}</dd>
            </div>
            <div>
              <dt>Учебная группа</dt>
              <dd>{operator.group}</dd>
            </div>
            <div>
              <dt>Режим / сложность</dt>
              <dd>
                {session.mode} · {session.difficulty}
              </dd>
            </div>
            <div>
              <dt>Сценарий</dt>
              <dd>{scenario.short}</dd>
            </div>
            <div>
              <dt>Время сессии</dt>
              <dd className="mono">{formatTime(session.elapsed)}</dd>
            </div>
            <div>
              <dt>Источник данных</dt>
              <dd>{isOnline ? 'Телеметрия 20 Гц (онлайн)' : 'Опорный профиль модели'}</dd>
            </div>
          </dl>
        </div>

        <div className="horizon-events">
          <div className="horizon-head">
            <h3>Последние события смены</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPage('journal')}>
              Все события ({journal.length})
              <UiIcon name="arrowUpRight" size={14} />
            </button>
          </div>
          <div className="horizon-events-list">
            {journal.length > 0 ? (
              journal
                .slice(-4)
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
