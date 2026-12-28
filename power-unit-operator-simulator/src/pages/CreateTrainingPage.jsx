// Назначение файла: Редакционный конфигуратор учебной сессии с открытой последовательностью и живой спецификацией.
import React, { useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import SessionTimelinePreview from '../components/SessionTimelinePreview';
import UiIcon from '../components/UiIcon';

const MODES = [
  {
    id: 'Тренировка',
    icon: 'activity',
    desc: 'Обучающий режим с возможностью поэтапных вмешательств и разбора действий'
  },
  {
    id: 'Экзамен',
    icon: 'shield',
    desc: 'Контрольная аттестация действий оператора без подсказок инструктора'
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
    <form className="configurator-split" onSubmit={handleSubmit}>
      {/* Левая открытая последовательность настройки (без карточных коробок) */}
      <div className="configurator-flow">
        <div className="configurator-intro">
          <h2>Параметры учебной сессии</h2>
          {mode === 'Экзамен' && <StatusBadge type="warning">ЭКЗАМЕНАЦИОННЫЙ РЕЖИМ</StatusBadge>}
        </div>

        <section className="flow-step">
          <div className="flow-step-index">01</div>
          <div className="flow-step-content">
            <div className="flow-step-head">
              <h3>Режим проведения</h3>
              <p>Определяет регламент фиксации действий и допустимость подсказок</p>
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
          </div>
        </section>

        <section className="flow-step">
          <div className="flow-step-index">02</div>
          <div className="flow-step-content">
            <div className="flow-step-head">
              <h3>Уровень сложности</h3>
              <p>Определяет интенсивность возмущения и допустимое окно реакции</p>
            </div>
            <div className="difficulty-scale" role="radiogroup" aria-label="Уровень сложности">
              {DIFFICULTIES.map((level, idx) => (
                <button
                  type="button"
                  key={level}
                  className={`diff-scale-btn ${difficulty === level ? 'selected' : ''}`}
                  onClick={() => setDifficulty(level)}
                  aria-pressed={difficulty === level}
                >
                  <span className="diff-bars" aria-hidden="true">
                    {[0, 1, 2, 3].map((b) => (
                      <i key={b} className={b <= idx ? 'on' : ''} />
                    ))}
                  </span>
                  <span>{level}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="flow-step">
          <div className="flow-step-index">03</div>
          <div className="flow-step-content">
            <div className="flow-step-head">
              <h3>Учебный сценарий</h3>
              <p>Выберите технологическое событие для отработки на модели ВВЭР-1200</p>
            </div>
            <div className="scenario-ledger">
              {scenarios.map((sc, idx) => (
                <button
                  type="button"
                  key={sc.id}
                  className={`scenario-ledger-row ${scenarioId === sc.id ? 'selected' : ''}`}
                  onClick={() => setScenarioId(sc.id)}
                  aria-pressed={scenarioId === sc.id}
                >
                  <span className="mono ledger-num">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="ledger-copy">
                    <strong>{sc.title}</strong>
                    <small>{sc.category}</small>
                  </span>
                  <StatusBadge type={sc.level === 'Сложная' ? 'warning' : 'neutral'}>
                    {sc.level}
                  </StatusBadge>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="flow-step">
          <div className="flow-step-index">04</div>
          <div className="flow-step-content">
            <div className="flow-step-head">
              <h3>Дата и время начала</h3>
              <p>Фиксация расписания в карточке запускаемой сессии</p>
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
          </div>
        </section>
      </div>

      {/* Правая закреплённая инженерная спецификация с живым профилем нагрузки */}
      <aside className="configurator-blueprint">
        <div className="blueprint-sheet">
          <div className="blueprint-head">
            <span className="command-col-kicker">Спецификация запуска</span>
            <h3>{scenario?.title || 'Сценарий не выбран'}</h3>
            <p>{scenario?.description}</p>
          </div>

          <SessionTimelinePreview mode={mode} difficulty={difficulty} scenarioId={scenario?.id} />

          <dl className="blueprint-kv">
            <div>
              <dt>Контур</dt>
              <dd>{scenario?.category || '—'}</dd>
            </div>
            <div>
              <dt>Режим</dt>
              <dd>{mode}</dd>
            </div>
            <div>
              <dt>Сложность</dt>
              <dd>{difficulty}</dd>
            </div>
            <div>
              <dt>Старт</dt>
              <dd className="mono">
                {plannedDate} · {plannedTime}
              </dd>
            </div>
          </dl>

          <div className="blueprint-foot">
            <div className="spec-note">
              <UiIcon name="info" size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                Соединение с моделью и телеметрия проверяются на экране мониторинга после старта.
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
