// Назначение файла: Интерактивная инженерная станция мониторинга ВВЭР-1200 с синхронизацией телеметрии, 3D-реактором и консолью воздействий.
import React, { useState } from 'react';
import TelemetryTrendChart from '../components/TelemetryTrendChart';
import CoreCrossSection from '../components/CoreCrossSection';
import StatusBadge from '../components/StatusBadge';
import AZConfirmModal from '../components/AZConfirmModal';
import UiIcon from '../components/UiIcon';
import { formatTime } from '../utils/formatters';
import simulatorService, { ALARM_NAMES } from '../services/simulatorService';

const FAULT_EVENTS = [
  { code: 'ГЦН-2', label: 'Отключение ГЦН-2', desc: 'Снижение расхода теплоносителя в петле №2' },
  { code: 'КД · P1', label: 'Рост давления первого контура', desc: 'Перевод КД в ручной режим, ТЭН на 100%' },
  { code: 'ПГ · H', label: 'Снижение уровня в ПГ', desc: 'Уменьшение расхода питательной воды' },
  { code: 'СЕТЬ', label: 'Отключение генератора от сети', desc: 'Размыкание выключателя генератора' }
];

const MOCK_OPERATOR_ACTIONS = [
  'Нажатие кнопки на БЩУ',
  'Подтверждение сигнала тревоги',
  'Переключение режима управления',
  'Проверка показаний приборов',
  'Отключение насоса оператором'
];

function pctOf(v, min, max) {
  return Math.max(4, Math.min(100, ((Number(v) - min) / (max - min)) * 100));
}

export default function LiveMonitorPage({
  session,
  operator,
  scenario,
  telemetry,
  telemetryHistory = [],
  connectionStatus = 'connected',
  addLog,
  onFinish
}) {
  const [selectedChannel, setSelectedChannel] = useState('power');
  const [modal, setModal] = useState(false);
  const [azModal, setAzModal] = useState(false);
  const [mockModal, setMockModal] = useState(false);
  const [mockAction, setMockAction] = useState(MOCK_OPERATOR_ACTIONS[0]);
  const [mockNotice, setMockNotice] = useState(false);

  const isOnline = connectionStatus === 'connected' && Boolean(telemetry.isRealData);

  const inject = (label) => {
    const sent = simulatorService.injectEvent(label);
    if (sent) {
      addLog('instructor', `Инструктор инициировал воздействие на модель: ${label}.`);
    } else {
      addLog('system', `Воздействие «${label}» не отправлено: нет соединения с сервером модели.`);
    }
    setModal(false);
  };

  const handleConfirmAz = () => {
    setAzModal(false);
    const sent = simulatorService.tripAz();
    if (sent) {
      addLog('instructor', 'Оператор подтвердил экстренный сброс аварийной защиты АЗ-1.');
    } else {
      addLog('system', 'Команда АЗ-1 не отправлена: нет соединения с сервером модели.');
    }
  };

  const handleResetSim = () => {
    if (window.confirm('Сбросить энергоблок в исходный номинальный стационарный режим 100%?')) {
      const sent = simulatorService.resetSim();
      if (sent) {
        addLog('system', 'Энергоблок сброшен в исходный режим 100% Nnom.');
      } else {
        addLog('system', 'Команда сброса не отправлена: нет соединения с сервером модели.');
      }
    }
  };

  const activeAlarms = Object.entries(telemetry.lamps || {})
    .filter(([lampId, active]) => active && ALARM_NAMES[lampId])
    .map(([lampId]) => ({ id: lampId, text: ALARM_NAMES[lampId] }));

  const channels = [
    {
      key: 'power',
      label: 'Мощность реактора',
      value: Number(telemetry.power || 0).toFixed(1),
      unit: '% Nном',
      range: 'Норма 95–105%',
      pct: pctOf(telemetry.power, 0, 115),
      state: telemetry.scramActive ? 'danger' : telemetry.power < 95 ? 'warning' : 'ok',
      linked: true
    },
    {
      key: 'primaryPressure',
      label: 'Давление I контура',
      value: Number(telemetry.primaryPressure || 0).toFixed(2),
      unit: 'МПа',
      range: 'Норма 15.5–16.6',
      pct: pctOf(telemetry.primaryPressure, 13.5, 18.0),
      state:
        telemetry.primaryPressure > 16.6 || telemetry.primaryPressure < 15.0 ? 'warning' : 'ok',
      linked: true
    },
    {
      key: 'outletTemp',
      label: 'T на выходе АЗ',
      value: Number(telemetry.outletTemp || 0).toFixed(1),
      unit: '°C',
      range: 'Предел 335 °C',
      pct: pctOf(telemetry.outletTemp, 280, 345),
      state: telemetry.outletTemp > 330 ? 'warning' : 'ok',
      linked: true
    },
    {
      key: 'sgLevel',
      label: 'Уровень ПГ',
      value: Number(telemetry.sgLevel || 0).toFixed(2),
      unit: 'м',
      range: 'Норма 2.2–2.6',
      pct: pctOf(telemetry.sgLevel, 1.5, 3.0),
      state: telemetry.sgLevel < 2.2 || telemetry.sgLevel > 2.6 ? 'warning' : 'ok',
      linked: true
    },
    {
      key: 'electric',
      label: 'Эл. мощность',
      value: `${telemetry.electric || 0}`,
      unit: 'МВт',
      range: telemetry.gridBreakerClosed ? 'В сети' : 'Отключён',
      pct: pctOf(telemetry.electric, 0, 1250),
      state: !telemetry.gridBreakerClosed ? 'danger' : 'ok',
      linked: false
    },
    {
      key: 'freq',
      label: 'Частота сети',
      value: typeof telemetry.freq === 'number' ? telemetry.freq.toFixed(2) : telemetry.freq,
      unit: 'Гц',
      range: 'Номинал 50.00 Гц',
      pct: pctOf(telemetry.freq || 50, 48.5, 51.5),
      state: 'ok',
      linked: false
    }
  ];

  return (
    <div className="monitor-studio">
      {/* Кокпит-полоса активной смены и статуса источника телеметрии */}
      <div className="surface-panel live-strip">
        <div className="live-strip-meta">
          <StatusBadge type={session.active ? 'live' : 'neutral'}>
            {session.active ? 'Сессия активна' : 'Пауза'}
          </StatusBadge>
          <strong>{operator.name}</strong>
          <span className="live-strip-sub">
            {session.mode} · {scenario.short} · {session.difficulty}
          </span>
          <StatusBadge type={isOnline ? 'info' : 'warning'}>
            {isOnline ? 'Телеметрия 20 Гц' : 'Опорный буфер (нет связи с сервером)'}
          </StatusBadge>
        </div>
        <div className="live-strip-actions">
          <span className="live-clock mono" aria-label="Время сессии">
            {formatTime(session.elapsed)}
          </span>
          <button type="button" className="btn btn-warning" onClick={() => setModal(true)}>
            <UiIcon name="alert" size={15} />
            Создать событие
          </button>
          <button type="button" className="btn btn-danger" onClick={onFinish}>
            <UiIcon name="x" size={15} />
            Завершить
          </button>
        </div>
      </div>

      {activeAlarms.length > 0 && (
        <section className="annunciator-strip" aria-label="Сработавшие защиты и сигнализации">
          <div className="annunciator-strip-head">
            <UiIcon name="alert" size={15} />
            <span>Сработавшие защиты и сигнализации БЩУ ({activeAlarms.length})</span>
          </div>
          <div className="annunciator-list">
            {activeAlarms.map((alm) => {
              const isCrit =
                alm.id.startsWith('LAMP_AZ') ||
                alm.id.startsWith('LAMP_CRIT') ||
                alm.id.endsWith('_TRIP');
              return (
                <span key={alm.id} className={`alarm-tile ${isCrit ? 'crit' : 'warn'}`}>
                  <b>{isCrit ? 'АЗ' : 'ПРЕДУПР'}</b>
                  <span>{alm.text}</span>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {mockNotice && (
        <div role="status" className="mock-notice">
          <span>Демонстрационное действие оператора добавлено в журнал сессии.</span>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setMockNotice(false)}
            aria-label="Закрыть уведомление"
          >
            <UiIcon name="x" size={14} />
          </button>
        </div>
      )}

      {/* Интерактивная инженерная станция: слева наблюдение и 3D-реактор, справа консоль воздействий */}
      <div className="monitor-desk">
        <div className="monitor-observe-col">
          {/* Единая полоса измерительных каналов (клик по каналу синхронизирует тренд) */}
          <section className="surface-panel telemetry-console-band" aria-label="Измерительные каналы энергоблока">
            <div className="surface-panel-head">
              <span className="surface-panel-title">Консоль параметров ВВЭР-1200</span>
            </div>
            <div className="telemetry-spectrum-grid">
              {channels.map((ch) => {
                const isSelected = ch.linked && selectedChannel === ch.key;
                return (
                  <button
                    type="button"
                    key={ch.key}
                    className={`spectrum-channel ${ch.state} ${isSelected ? 'selected' : ''}`}
                    onClick={() => ch.linked && setSelectedChannel(ch.key)}
                  >
                    <div className="spectrum-channel-top">
                      <span>{ch.label}</span>
                      <i className={`telemetry-state-dot ${ch.state === 'ok' ? '' : ch.state}`} />
                    </div>
                    <div className="spectrum-channel-val tabular">
                      <strong>{ch.value}</strong>
                      <small>{ch.unit}</small>
                    </div>
                    <div className="twin-gauge-track">
                      <span
                        className={`twin-gauge-fill ${ch.state}`}
                        style={{ width: `${ch.pct}%` }}
                      />
                    </div>
                    <span className="spectrum-channel-range">{ch.range}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3D-разрез реактора + Центральная гексагональная картограмма 61 ТВС (избирательный HUD-акцент) */}
          <section className="hud-stage monitor-section">
            <div className="surface-panel-head">
              <span className="surface-panel-title">Активная зона ВВЭР-1200 · объёмный разрез и картограмма 61 ТВС</span>
              <StatusBadge type={telemetry.scramActive ? 'danger' : isOnline ? 'ok' : 'info'}>
                {telemetry.scramActive
                  ? 'АЗ-1: сброс стержней'
                  : isOnline
                    ? 'Данные модели'
                    : 'Опорная карта'}
              </StatusBadge>
            </div>
            <div className="monitor-section-body">
              <CoreCrossSection telemetry={telemetry} />
            </div>
          </section>

          {/* Интерактивный график временных рядов */}
          <section className="surface-panel monitor-section">
            <div className="surface-panel-head">
              <span className="surface-panel-title">Временные ряды и область допустимых значений</span>
              <StatusBadge type={isOnline ? 'live' : 'warning'}>
                {isOnline ? 'Живой поток 20 Гц' : 'Опорный буфер (офлайн)'}
              </StatusBadge>
            </div>
            <div className="monitor-section-body">
              <TelemetryTrendChart
                history={telemetryHistory}
                isOnline={isOnline}
                selectedChannel={selectedChannel}
                onSelectChannel={setSelectedChannel}
              />
            </div>
          </section>
        </div>

        {/* Выделенная консоль управления моделью */}
        <aside className="surface-panel monitor-command-col" aria-label="Пульт воздействий инструктора">
          <div className="surface-panel-head">
            <span className="surface-panel-title">Воздействия инструктора</span>
          </div>

          <div className="command-col-body">
            <p className="command-col-desc">
              Команды немедленно передаются в математическую модель энергоблока и фиксируются в журнале.
            </p>

            <div className="command-trigger-list">
              {FAULT_EVENTS.map((ev) => (
                <button
                  type="button"
                  className="command-trigger"
                  onClick={() => inject(ev.label)}
                  key={ev.label}
                >
                  <div className="command-trigger-top">
                    <span className="command-trigger-code mono">{ev.code}</span>
                    <span className="command-trigger-verb">Ввести →</span>
                  </div>
                  <strong>{ev.label}</strong>
                  <small>{ev.desc}</small>
                </button>
              ))}
            </div>

            <div className="emergency-deck">
              <div className="emergency-deck-head">
                <UiIcon name="alert" size={16} />
                <span>Аварийная защита и сброс</span>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-wide"
                onClick={() => setAzModal(true)}
              >
                <UiIcon name="alert" size={16} />
                Сброс аварийной защиты АЗ-1
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-wide"
                onClick={handleResetSim}
              >
                <UiIcon name="refresh" size={15} />
                Сбросить блок в 100% Nном
              </button>
            </div>

            <div className="demo-deck">
              <span className="command-col-kicker">Журналирование без команды в модель</span>
              <button
                type="button"
                className="btn btn-secondary btn-wide"
                onClick={() => setMockModal(true)}
              >
                <UiIcon name="gamepad" size={15} />
                Имитировать действие оператора
              </button>
            </div>
          </div>
        </aside>
      </div>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inject-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-header-title">
                <UiIcon name="alert" size={17} style={{ color: 'var(--status-warn)' }} />
                <h3 id="inject-modal-title">Создать внештатное воздействие</h3>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setModal(false)}
                aria-label="Закрыть окно"
              >
                <UiIcon name="x" size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                Выберите технологическое отклонение для немедленной передачи в активную
                математическую модель энергоблока.
              </p>
              <div className="command-trigger-list">
                {FAULT_EVENTS.map((ev) => (
                  <button
                    type="button"
                    className="command-trigger"
                    onClick={() => inject(ev.label)}
                    key={ev.label}
                  >
                    <div className="command-trigger-top">
                      <span className="command-trigger-code mono">{ev.code}</span>
                      <span className="command-trigger-verb">Ввести →</span>
                    </div>
                    <strong>{ev.label}</strong>
                    <small>{ev.desc}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setModal(false)}>
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}

      {mockModal && (
        <div className="modal-backdrop" onClick={() => setMockModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mock-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-header-title">
                <UiIcon name="gamepad" size={17} />
                <h3 id="mock-title">Учебная имитация действия оператора</h3>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setMockModal(false)}
                aria-label="Закрыть окно"
              >
                <UiIcon name="x" size={16} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                Запись будет добавлена в журнал сессии как демонстрационное действие оператора.
                Команда на сервер симуляции при этом не отправляется.
              </p>
              <div className="field-group">
                <label className="field-label" htmlFor="mock-action-select">
                  Действие на пульте БЩУ
                </label>
                <select
                  id="mock-action-select"
                  className="select"
                  value={mockAction}
                  onChange={(e) => setMockAction(e.target.value)}
                >
                  {MOCK_OPERATOR_ACTIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setMockModal(false)}>
                Отмена
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  addLog('student', `ДЕМО: ${mockAction}.`);
                  setMockModal(false);
                  setMockNotice(true);
                }}
              >
                <UiIcon name="check" size={15} />
                Добавить в журнал
              </button>
            </div>
          </div>
        </div>
      )}

      <AZConfirmModal
        isOpen={azModal}
        onConfirm={handleConfirmAz}
        onCancel={() => setAzModal(false)}
      />
    </div>
  );
}
