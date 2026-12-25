// Назначение файла: Оперативная сводка энергоблока и активной учебной сессии.
import React from 'react';
import StatusBadge from '../components/StatusBadge';
import Panel from '../components/Panel';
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
  const activeRcpCount = Array.isArray(telemetry.rcpStates)
    ? telemetry.rcpStates.filter(Boolean).length
    : telemetry.rcpCountActive ?? 4;

  const readings = [
    [
      'Давление I контура',
      telemetry.primaryPressure,
      'МПа',
      'Норма 15.5–16.6',
      telemetry.primaryPressure > 16.6 || telemetry.primaryPressure < 15 ? 'warning' : 'normal'
    ],
    [
      'T на выходе АЗ',
      telemetry.outletTemp,
      '°C',
      'Предел 335 °C',
      telemetry.outletTemp > 330 ? 'warning' : 'normal'
    ],
    [
      'Уровень в ПГ',
      telemetry.sgLevel,
      'м',
      'Норма 2.2–2.6',
      telemetry.sgLevel < 2.2 || telemetry.sgLevel > 2.6 ? 'warning' : 'normal'
    ],
    [
      'Эл. мощность',
      telemetry.electric,
      'МВт',
      telemetry.gridBreakerClosed ? 'Генератор в сети' : 'Отключён от сети',
      !telemetry.gridBreakerClosed ? 'danger' : 'normal'
    ],
    ['Частота сети', freqFormatted, 'Гц', 'Номинал 50.00', 'normal']
  ];

  return (
    <div className="page-stack">
      <section className="ops-header" aria-label="Сводное состояние энергоблока">
        <div className="ops-header-main">
          <div className="ops-primary-metric">
            <span className="ops-primary-label">Мощность реактора</span>
            <div className={`ops-primary-value ${powerState}`}>
              <span>{power.toFixed(1)}</span>
              <small>% Nном</small>
            </div>
          </div>
          <div className="ops-header-copy">
            <div className="ops-header-title-row">
              <h2>Текущее состояние энергоблока</h2>
              <StatusBadge type={telemetry.scramActive ? 'danger' : power < 95 ? 'warning' : 'ok'}>
                {telemetry.scramActive
                  ? 'АЗ-1 активна'
                  : power < 95
                    ? 'Снижение мощности'
                    : 'Номинальный режим'}
              </StatusBadge>
            </div>
            <p>
              {isOnline
                ? 'Активен поток телеметрии математической модели ВВЭР-1200 (20 Гц).'
                : 'Опорные параметры учебной модели. Подключите сервер симуляции (порт 3000) для живой телеметрии.'}
            </p>
          </div>
        </div>

        <div className="ops-header-actions">
          <button type="button" className="btn btn-primary" onClick={() => setPage('live')}>
            <UiIcon name="activity" size={16} />
            Открыть мониторинг
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setPage('create')}>
            <UiIcon name="plus" size={16} />
            Новая сессия
          </button>
        </div>
      </section>

      <section className="metric-rail" aria-label="Ключевые технологические параметры">
        {readings.map(([label, value, unit, range, state]) => (
          <div className="metric-rail-cell" key={label}>
            <div className="metric-rail-head">
              <span>{label}</span>
              <span className={`telemetry-state-dot ${state}`} />
            </div>
            <div className="metric-rail-val">
              <span>{value}</span>
              <small>{unit}</small>
            </div>
            <span className="metric-rail-range">{range}</span>
          </div>
        ))}
      </section>

      <div className="dashboard-split">
        <div className="dashboard-col">
          <Panel
            title="Технологическая схема энергоблока"
            subtitle="Интерактивный контроль контуров и ГЦН"
            meta={
              <StatusBadge type={activeRcpCount === 4 ? 'ok' : 'warning'}>
                ГЦН: {activeRcpCount} / 4 в работе
              </StatusBadge>
            }
          >
            <PlantMimic telemetry={telemetry} />
          </Panel>

          <Panel
            title="Последние события смены"
            subtitle={`Всего записей: ${journal.length}`}
            meta={
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPage('journal')}
              >
                Открыть журнал
                <UiIcon name="arrowUpRight" size={14} />
              </button>
            }
            flush
          >
            {journal.length > 0 ? (
              journal
                .slice(-5)
                .reverse()
                .map((event, idx) => <EventRow event={event} key={`${event.time}-${idx}`} />)
            ) : (
              <div className="empty-state">Событий в текущей учебной сессии пока нет.</div>
            )}
          </Panel>
        </div>

        <div className="dashboard-col">
          <Panel
            title="Активная учебная сессия"
            meta={
              <StatusBadge type={session.active ? 'live' : 'neutral'}>
                {session.active ? 'В работе' : 'Завершена'}
              </StatusBadge>
            }
            flush
          >
            <div className="dossier-list">
              <div className="dossier-row">
                <span>Оператор</span>
                <strong>{operator.name}</strong>
              </div>
              <div className="dossier-row">
                <span>Учебная группа</span>
                <strong>{operator.group}</strong>
              </div>
              <div className="dossier-row">
                <span>Режим</span>
                <strong>{session.mode}</strong>
              </div>
              <div className="dossier-row">
                <span>Сценарий</span>
                <strong>{scenario.short}</strong>
              </div>
              <div className="dossier-row">
                <span>Сложность</span>
                <strong>{session.difficulty}</strong>
              </div>
              <div className="dossier-row">
                <span>Длительность</span>
                <strong className="mono">{formatTime(session.elapsed)}</strong>
              </div>
              <div className="dossier-row">
                <span>Тепловая мощность</span>
                <strong className="mono">{telemetry.powerMW} МВт</strong>
              </div>
              <div className="dossier-row">
                <span>Перепад температур ΔT</span>
                <strong className="mono">{telemetry.deltaT} °C</strong>
              </div>
            </div>
            <div className="dossier-footer">
              <button
                type="button"
                className="btn btn-secondary btn-wide"
                onClick={() => setPage('live')}
              >
                Перейти к пульту мониторинга
              </button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
