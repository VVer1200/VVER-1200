// Назначение файла: Визуальный конфигуратор учебной симуляции с открытой структурой настроек, единой шкалой сложности и спецификацией.
import React, { useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import SessionTimelinePreview from '../components/SessionTimelinePreview';
import { SCENARIO_MEDIA } from '../components/ScenarioFaultSimulator';
import UiIcon from '../components/UiIcon';

const MODES = [
  {
    id: 'Тренировка',
    icon: 'activity',
    desc: 'Обучающий режим с поэтапными вмешательствами и разбором действий'
  },
  {
    id: 'Экзамен',
    icon: 'shield',
    desc: 'Контрольная аттестация действий оператора без подсказок инструктора'
  }
];

const DIFFICULTIES = [
  { id: 'Начальная', hint: 'Базовая скорость развития' },
  { id: 'Средняя', hint: 'Штатный регламент БЩУ' },
  { id: 'Сложная', hint: 'Сокращённое окно реакции' },
  { id: 'Экспертная', hint: 'Максимальная нагрузка смены' }
];

export default function CreateTrainingPage({ scenarios = [], onStart }) {
  const [mode, setMode] = useState('Тренировка');
  const [difficulty, setDifficulty] = useState('Средняя');
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id || 'rcp');
  const [plannedDate, setPlannedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [plannedTime, setPlannedTime] = useState('14:00');

  const scenario = scenarios.find((s) => s.id === scenarioId) || scenarios[0];
  const media = SCENARIO_MEDIA[scenario?.id] || SCENARIO_MEDIA.rcp;
  const diffIdx = Math.max(0, DIFFICULTIES.findIndex((d) => d.id === difficulty));
  const diffFillPct = (diffIdx / (DIFFICULTIES.length - 1)) * 100;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (typeof onStart === 'function') {
      onStart({ mode, operatorId: 1, difficulty, scenarioId, plannedDate, plannedTime });
    }
  };

  return (
    <form className="configurator-split" onSubmit={handleSubmit}>
      {/* Левая рабочая область: единая спокойная поверхность с открытыми секциями и разделителями */}
      <div className="surface-panel config-left-studio">
        <div className="surface-panel-head">
          <h2 className="surface-panel-title">Параметры учебной сессии</h2>
          {mode === 'Экзамен' && <StatusBadge type="warning">ЭКЗАМЕНАЦИОННЫЙ РЕЖИМ</StatusBadge>}
        </div>

        <div className="config-sections-flow">
          {/* 01. Режим проведения */}
          <section className="config-section">
            <div className="config-section-head">
              <h3>Режим проведения</h3>
            </div>
            <div className="mode-switch-grid">
              {MODES.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  className={`mode-tile ${mode === m.id ? 'selected active' : ''}`}
                  onClick={() => setMode(m.id)}
                  aria-pressed={mode === m.id}
                >
                  <div className="mode-tile-top">
                    <span>{m.id}</span>
                    <UiIcon name={m.icon} size={18} />
                  </div>
                  <p>{m.desc}</p>
                </button>
              ))}
            </div>
          </section>

          {/* 02. Единая интерактивная шкала сложности */}
          <section className="config-section">
            <div className="config-section-head">
              <h3>Уровень сложности</h3>
              <span>{DIFFICULTIES[diffIdx]?.hint}</span>
            </div>

            <div className="unified-diff-scale" role="radiogroup" aria-label="Уровень сложности">
              <div className="unified-diff-track" aria-hidden="true">
                <span className="unified-diff-fill" style={{ width: `${diffFillPct}%` }} />
              </div>
              <div className="unified-diff-stops">
                {DIFFICULTIES.map((level, idx) => {
                  const isActive = difficulty === level.id;
                  const isReached = idx <= diffIdx;
                  return (
                    <button
                      type="button"
                      key={level.id}
                      className={`unified-diff-stop ${isActive ? 'selected' : ''} ${isReached ? 'reached' : ''}`}
                      onClick={() => setDifficulty(level.id)}
                      aria-pressed={isActive}
                    >
                      <span className="unified-diff-node" aria-hidden="true" />
                      <span className="unified-diff-label">{level.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 03. Выбор сценария (инженерный реестр с полным, необрезанным кадром оборудования) */}
          <section className="config-section" aria-label="Выбор учебного сценария">
            <div className="config-section-head">
              <h3>Учебный сценарий</h3>
            </div>

            <div className="config-scn-list">
              {scenarios.map((sc, idx) => {
                const scMedia = SCENARIO_MEDIA[sc.id] || SCENARIO_MEDIA.rcp;
                const isSelected = scenarioId === sc.id;
                return (
                  <button
                    type="button"
                    key={sc.id}
                    className={`config-scn-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => setScenarioId(sc.id)}
                    aria-pressed={isSelected}
                  >
                    <div className="config-scn-frame">
                      <img src={scMedia.image} alt={sc.short} />
                    </div>
                    <div className="config-scn-info">
                      <div className="config-scn-meta">
                        <span className="mono config-scn-idx">0{idx + 1}</span>
                        <span className="config-scn-cat">{sc.category}</span>
                      </div>
                      <strong>{sc.title}</strong>
                    </div>
                    <StatusBadge type={sc.level === 'Сложная' ? 'warning' : 'info'}>
                      {sc.level}
                    </StatusBadge>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 04. Дата и время начала */}
          <section className="config-section">
            <div className="config-section-head">
              <h3>Дата и время начала</h3>
            </div>
            <div className="schedule-fields">
              <div className="field-group">
                <label className="field-label" htmlFor="session-date">
                  Дата проведения
                </label>
                <input
                  id="session-date"
                  type="date"
                  className="input"
                  value={plannedDate}
                  onChange={(e) => setPlannedDate(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="session-time">
                  Время начала
                </label>
                <input
                  id="session-time"
                  type="time"
                  className="input"
                  value={plannedTime}
                  onChange={(e) => setPlannedTime(e.target.value)}
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Правая рабочая область: интерактивная спецификация с чистым необрезанным изображением без наложения текста */}
      <aside className="configurator-blueprint">
        <div className="surface-panel blueprint-sheet">
          <div className="blueprint-visual-stage" key={scenario?.id}>
            <img src={media.image} alt={media.unitName} className="blueprint-clean-img" />
          </div>

          <div className="blueprint-body">
            <div className="blueprint-title-block">
              <div className="blueprint-title-meta">
                <span>{scenario?.category || 'ВВЭР-1200'}</span>
                <StatusBadge type={scenario?.level === 'Сложная' ? 'warning' : 'info'}>
                  {scenario?.level || 'Средняя'}
                </StatusBadge>
              </div>
              <h3>{scenario?.title || 'Сценарий не выбран'}</h3>
              <p>{scenario?.description}</p>
            </div>

            <SessionTimelinePreview mode={mode} difficulty={difficulty} scenarioId={scenario?.id} />

            <dl className="blueprint-kv-grid">
              <div>
                <dt>Режим</dt>
                <dd>{mode}</dd>
              </div>
              <div>
                <dt>Сложность</dt>
                <dd>{difficulty}</dd>
              </div>
              <div>
                <dt>Дата и время</dt>
                <dd className="mono">
                  {plannedDate} · {plannedTime}
                </dd>
              </div>
              <div>
                <dt>Узел модели</dt>
                <dd>{scenario?.short || '—'}</dd>
              </div>
            </dl>

            <div className="spec-note">
              <UiIcon name="info" size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                Подключение к серверу модели и живая телеметрия проверяются после запуска на экране
                мониторинга.
              </span>
            </div>

            <button type="submit" className="btn btn-primary btn-lg btn-wide">
              <UiIcon name="play" size={16} />
              Запустить: {mode}
            </button>
          </div>
        </div>
      </aside>
    </form>
  );
}
