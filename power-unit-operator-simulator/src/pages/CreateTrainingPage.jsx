// Назначение файла: Планирование и конфигурация учебной сессии (тренировка или экзамен).
import React, { useState } from 'react';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
import SessionTimelinePreview from '../components/SessionTimelinePreview';
import UiIcon from '../components/UiIcon';

const MODES = [
  {
    id: 'Тренировка',
    icon: 'activity',
    desc: 'Обучающий режим с возможностью подсказок и поэтапных вмешательств инструктора'
  },
  {
    id: 'Экзамен',
    icon: 'shield',
    desc: 'Контрольная проверка действий оператора с фиксацией итоговой оценки без подсказок'
  }
];

const DIFFICULTIES = ['Начальная', 'Средняя', 'Сложная', 'Экспертная'];

export default function CreateTrainingPage({ scenarios = [], onStart }) {
  const [mode, setMode] = useState('Тренировка');
  const [difficulty, setDifficulty] = useState('Средняя');
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id || 'rcp');
  const [plannedDate, setPlannedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [plannedTime, setPlannedTime] = useState('14:00');

  const scenario = scenarios.find((s) => s.id === scenarioId) || scenarios[0];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (typeof onStart === 'function') {
      onStart({ mode, operatorId: 1, difficulty, scenarioId, plannedDate, plannedTime });
    }
  };

  return (
    <form className="planner-layout" onSubmit={handleSubmit}>
      <div className="config-sheet">
        <div className="panel-head">
          <div className="panel-head-title">
            <h3>Параметры учебной сессии</h3>
            <span className="panel-head-sub">Последовательная настройка запуска</span>
          </div>
          {mode === 'Экзамен' && <StatusBadge type="warning">ЭКЗАМЕНАЦИОННЫЙ РЕЖИМ</StatusBadge>}
        </div>

        <section className="config-section">
          <div className="config-section-head">
            <h3>Режим проведения</h3>
            <p>Определяет регламент фиксации и помощи</p>
          </div>
          <div className="mode-options">
            {MODES.map((m) => (
              <button
                type="button"
                key={m.id}
                className={`mode-option ${mode === m.id ? 'selected active' : ''}`}
                onClick={() => setMode(m.id)}
                aria-pressed={mode === m.id}
              >
                <div className="mode-option-head">
                  <span>{m.id}</span>
                  <UiIcon name={m.icon} size={17} />
                </div>
                <span className="mode-option-desc">{m.desc}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="config-section">
          <div className="config-section-head">
            <h3>Уровень сложности</h3>
            <p>Влияет на интенсивность и критерии разбора</p>
          </div>
          <div className="difficulty-bar" role="radiogroup" aria-label="Уровень сложности">
            {DIFFICULTIES.map((level) => (
              <button
                type="button"
                key={level}
                className={`difficulty-btn ${difficulty === level ? 'selected' : ''}`}
                onClick={() => setDifficulty(level)}
                aria-pressed={difficulty === level}
              >
                {level}
              </button>
            ))}
          </div>
        </section>

        <section className="config-section">
          <div className="config-section-head">
            <h3>Учебный сценарий</h3>
            <p>Выберите ситуацию для отработки на модели ВВЭР-1200</p>
          </div>
          <div className="scenario-picker-list">
            {scenarios.map((sc, idx) => (
              <button
                type="button"
                key={sc.id}
                className={`scenario-picker-row ${scenarioId === sc.id ? 'selected' : ''}`}
                onClick={() => setScenarioId(sc.id)}
                aria-pressed={scenarioId === sc.id}
              >
                <span className="scenario-picker-code">
                  SCN-{String(idx + 1).padStart(2, '0')}
                </span>
                <span className="scenario-picker-copy">
                  <strong>{sc.title}</strong>
                  <small>{sc.category}</small>
                </span>
                <StatusBadge type={sc.level === 'Сложная' ? 'warning' : 'neutral'}>
                  {sc.level}
                </StatusBadge>
              </button>
            ))}
          </div>
        </section>

        <section className="config-section">
          <div className="config-section-head">
            <h3>Расписание запуска</h3>
            <p>Плановые дата и время проведения занятия</p>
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

      <aside className="planner-summary">
        <Panel
          title="Спецификация сессии"
          meta={
            scenario ? (
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {scenario.id.toUpperCase()}
              </span>
            ) : null
          }
          flush
        >
          <div className="panel-body" style={{ borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <h4 style={{ fontSize: 'var(--text-md)', fontWeight: 600, marginBottom: '6px' }}>
                {scenario?.title || 'Сценарий не выбран'}
              </h4>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {scenario?.description}
              </p>
            </div>
            <SessionTimelinePreview
              mode={mode}
              difficulty={difficulty}
              scenarioId={scenario?.id}
            />
          </div>
          <div className="dossier-list">
            <div className="dossier-row">
              <span>Контур / система</span>
              <strong>{scenario?.category || '—'}</strong>
            </div>
            <div className="dossier-row">
              <span>Режим</span>
              <strong>{mode}</strong>
            </div>
            <div className="dossier-row">
              <span>Сложность</span>
              <strong>{difficulty}</strong>
            </div>
            <div className="dossier-row">
              <span>Запланировано</span>
              <strong className="mono">
                {plannedDate} {plannedTime}
              </strong>
            </div>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="spec-note">
              <UiIcon name="info" size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>
                Подключение оператора и живая телеметрия проверяются на экране мониторинга после
                запуска сессии.
              </span>
            </div>
            <button type="submit" className="btn btn-primary btn-lg btn-wide">
              <UiIcon name="play" size={16} />
              Запустить: {mode}
            </button>
          </div>
        </Panel>
      </aside>
    </form>
  );
}
