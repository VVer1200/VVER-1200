// Назначение файла: Пульт мониторинга реального времени: осциллограф, 61 ТВС картограмма АЗ и воздействия инструктора.
import React, { useState } from 'react';
import TelemetryCard from '../components/TelemetryCard';
import TelemetryTrendChart from '../components/TelemetryTrendChart';
import CoreCrossSection from '../components/CoreCrossSection';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
import AZConfirmModal from '../components/AZConfirmModal';
import UiIcon from '../components/UiIcon';
import { formatTime } from '../utils/formatters';
import simulatorService, { ALARM_NAMES } from '../services/simulatorService';

const FAULT_EVENTS = [
  { label: 'Отключение ГЦН-2', desc: 'Снижение расхода теплоносителя в петле №2' },
  { label: 'Рост давления первого контура', desc: 'Перевод КД в ручной режим, ТЭН на 100%' },
  { label: 'Снижение уровня в ПГ', desc: 'Уменьшение расхода питательной воды' },
  { label: 'Отключение генератора от сети', desc: 'Размыкание выключателя генератора' }
];

const MOCK_OPERATOR_ACTIONS = [
  'Нажатие кнопки на БЩУ',
  'Подтверждение сигнала тревоги',
  'Переключение режима управления',
  'Проверка показаний приборов',
  'Отключение насоса оператором'
];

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

  return (
    <div className="page-stack">
      <div className="live-session-bar">
        <div className="live-session-meta">
          <StatusBadge type={session.active ? 'live' : 'neutral'}>
            {session.active ? 'LIVE' : 'Пауза'}
          </StatusBadge>
          <b>{operator.name}</b>
          <span className="meta-sep">
            {session.mode} · {scenario.short} · {session.difficulty}
          </span>
        </div>
        <div className="live-session-controls">
          <span className="live-timer" aria-label="Время сессии">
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

      <div className="monitor-top-grid">
        <Panel
          title="Временные ряды телеметрии"
          subtitle="Наведите курсор на график для чтения точного отсчёта"
          meta={
            <StatusBadge type={isOnline ? 'live' : 'warning'}>
              {isOnline ? 'Модель подключена' : 'Нет связи с моделью'}
            </StatusBadge>
          }
        >
          <TelemetryTrendChart history={telemetryHistory} isOnline={isOnline} />
        </Panel>

        <Panel title="Измерительные каналы" subtitle="Текущие показания и допуски">
          <div className="telemetry-matrix">
            <TelemetryCard
              label="Мощность реактора"
              value={telemetry.power}
              unit="%"
              range="Диапазон 95–105%"
              state={telemetry.scramActive ? 'danger' : telemetry.power < 95 ? 'warning' : 'normal'}
            />
            <TelemetryCard
              label="Давление I контура"
              value={telemetry.primaryPressure}
              unit="МПа"
              range="Норма 15.5–16.6"
              state={
                telemetry.primaryPressure > 16.6 || telemetry.primaryPressure < 15.0
                  ? 'warning'
                  : 'normal'
              }
            />
            <TelemetryCard
              label="T на выходе АЗ"
              value={telemetry.outletTemp}
              unit="°C"
              range="Предельное 335 °C"
              state={telemetry.outletTemp > 330 ? 'warning' : 'normal'}
            />
            <TelemetryCard
              label="Уровень ПГ"
              value={telemetry.sgLevel}
              unit="м"
              range="Норма 2.2–2.6"
              state={telemetry.sgLevel < 2.2 || telemetry.sgLevel > 2.6 ? 'warning' : 'normal'}
            />
            <TelemetryCard
              label="Эл. мощность"
              value={telemetry.electric}
              unit="МВт"
              range={telemetry.gridBreakerClosed ? 'Генератор в сети' : 'Отключён от сети'}
              state={!telemetry.gridBreakerClosed ? 'danger' : 'normal'}
            />
            <TelemetryCard
              label="Частота"
              value={typeof telemetry.freq === 'number' ? telemetry.freq.toFixed(2) : telemetry.freq}
              unit="Гц"
              range="Номинал 50.00 Гц"
            />
          </div>
        </Panel>
      </div>

      {/* Уникальная для Мониторинга пара: 61-ТВС картограмма активной зоны + пульт воздействий */}
      <div className="monitor-bottom-grid">
        <Panel
          title="Картограмма активной зоны (61 ТВС)"
          subtitle="Наведите или нажмите на любую сборку для контроля температуры, Kq и ОР СУЗ"
          meta={
            <StatusBadge type={telemetry.scramActive ? 'danger' : isOnline ? 'live' : 'warning'}>
              {telemetry.scramActive ? 'АЗ-1 СБРОС' : isOnline ? 'РЕАКТОР ОНЛАЙН' : 'ОПОРНАЯ КАРТА'}
            </StatusBadge>
          }
        >
          <CoreCrossSection telemetry={telemetry} />
        </Panel>

        <Panel title="Воздействия инструктора" subtitle="Передача команд в модель ВВЭР-1200">
          <div className="fault-action-list">
            {FAULT_EVENTS.map((ev) => (
              <button
                type="button"
                className="fault-action-btn"
                onClick={() => inject(ev.label)}
                key={ev.label}
              >
                <div className="fault-action-text">
                  <b>{ev.label}</b>
                  <small>{ev.desc}</small>
                </div>
                <UiIcon name="plus" size={16} />
              </button>
            ))}
          </div>

          <div className="safety-command-zone">
            <span className="safety-command-label">Защита и сброс режима</span>
            <div className="safety-command-row">
              <button type="button" className="btn btn-danger" onClick={() => setAzModal(true)}>
                <UiIcon name="alert" size={15} />
                Сброс АЗ-1
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleResetSim}>
                <UiIcon name="refresh" size={15} />
                Сброс в 100%
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-wide"
              onClick={() => setMockModal(true)}
            >
              <UiIcon name="gamepad" size={15} />
              Имитировать действие оператора
            </button>
          </div>
        </Panel>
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
              <div className="fault-action-list">
                {FAULT_EVENTS.map((ev) => (
                  <button
                    type="button"
                    className="fault-action-btn"
                    onClick={() => inject(ev.label)}
                    key={ev.label}
                  >
                    <div className="fault-action-text">
                      <b>{ev.label}</b>
                      <small>{ev.desc}</small>
                    </div>
                    <UiIcon name="plus" size={16} />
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
