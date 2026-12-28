// Назначение файла: Рабочее пространство мониторинга: зона наблюдения слева и выделенный пульт воздействий справа.
import React, { useState } from 'react';
import TelemetryCard from '../components/TelemetryCard';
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
    <div className="monitor-studio">
      {/* Открытая верхняя полоса активной смены */}
      <div className="live-strip">
        <div className="live-strip-meta">
          <StatusBadge type={session.active ? 'live' : 'neutral'}>
            {session.active ? 'Активна' : 'Пауза'}
          </StatusBadge>
          <strong>{operator.name}</strong>
          <span className="live-strip-sub">
            {session.mode} · {scenario.short} · {session.difficulty}
          </span>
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

      {/* Двухзонный рабочий стол: слева НАБЛЮДЕНИЕ (телеметрия + картограмма), справа УПРАВЛЕНИЕ */}
      <div className="monitor-desk">
        <div className="monitor-observe-col">
          {/* Единая 6-канальная измерительная панель (НЕ 6 отдельных карточек!) */}
          <section className="instrument-unified-bar" aria-label="Измерительные каналы энергоблока">
            <TelemetryCard
              label="Мощность реактора"
              value={telemetry.power}
              unit="%"
              range="Норма 95–105%"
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
              range="Предел 335 °C"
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
          </section>

          {/* Выразительный блок временных рядов телеметрии */}
          <section className="monitor-section">
            <div className="monitor-section-head">
              <div>
                <h3>Временные ряды телеметрии</h3>
                <p>Наведите курсор на кривую для точного считывания отсчёта и сравнения с допуском</p>
              </div>
              <StatusBadge type={isOnline ? 'live' : 'neutral'}>
                {isOnline ? 'Живой поток 20 Гц' : 'Опорный буфер (офлайн)'}
              </StatusBadge>
            </div>
            <TelemetryTrendChart history={telemetryHistory} isOnline={isOnline} />
          </section>

          {/* Крупная самостоятельная картограмма 61 ТВС активной зоны */}
          <section className="monitor-section">
            <div className="monitor-section-head">
              <div>
                <h3>Картограмма активной зоны (61 ТВС)</h3>
                <p>Локальное тепловое поле, кластеры ОР СУЗ и распределение по 4 петлям I контура</p>
              </div>
              <StatusBadge type={telemetry.scramActive ? 'danger' : isOnline ? 'ok' : 'neutral'}>
                {telemetry.scramActive ? 'АЗ-1: сброс стержней' : isOnline ? 'Данные модели' : 'Опорная карта'}
              </StatusBadge>
            </div>
            <CoreCrossSection telemetry={telemetry} />
          </section>
        </div>

        {/* Выделенная колонка активного управления (визуально отделена от наблюдения) */}
        <aside className="monitor-command-col" aria-label="Пульт воздействий инструктора">
          <div className="command-col-head">
            <span className="command-col-kicker">Управление моделью</span>
            <h3>Воздействия инструктора</h3>
            <p>Выбор команды немедленно изменяет состояние учебной модели ВВЭР-1200.</p>
          </div>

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
                  <span className="command-trigger-verb">Ввести</span>
                </div>
                <strong>{ev.label}</strong>
                <small>{ev.desc}</small>
              </button>
            ))}
          </div>

          <div className="emergency-deck">
            <div className="emergency-deck-head">
              <UiIcon name="alert" size={16} />
              <span>Аварийные команды и сброс</span>
            </div>
            <button type="button" className="btn btn-danger btn-wide" onClick={() => setAzModal(true)}>
              <UiIcon name="alert" size={16} />
              Сброс аварийной защиты АЗ-1
            </button>
            <button type="button" className="btn btn-secondary btn-wide" onClick={handleResetSim}>
              <UiIcon name="refresh" size={15} />
              Сбросить блок в 100% Nном
            </button>
          </div>

          <div className="demo-deck">
            <span className="command-col-kicker">Журналирование без команды в модель</span>
            <button
              type="button"
              className="btn btn-ghost btn-wide"
              style={{ border: '1px solid var(--rule-default)' }}
              onClick={() => setMockModal(true)}
            >
              <UiIcon name="gamepad" size={15} />
              Имитировать действие оператора
            </button>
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
                      <span className="command-trigger-verb">Ввести</span>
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
