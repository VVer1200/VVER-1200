// Назначение файла: Визуальная библиотека объёмных 3D-симуляций сценариев энергоблока ВВЭР-1200.
import React, { useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import ScenarioFaultSimulator, { SCENARIO_MEDIA } from '../components/ScenarioFaultSimulator';
import UiIcon from '../components/UiIcon';

export default function ScenariosPage({ scenarios = [], setPage }) {
  const [category, setCategory] = useState('all');
  const [selectedId, setSelectedId] = useState(scenarios[0]?.id || null);

  const categories = ['all', ...new Set(scenarios.map((s) => s.category))];
  const filtered = scenarios.filter((s) => category === 'all' || s.category === category);
  const activeScenario =
    filtered.find((s) => s.id === selectedId) || filtered[0] || scenarios[0] || null;

  return (
    <div className="scenarios-studio">
      <div className="surface-panel scenarios-filter-bar">
        <div className="underline-tabs" role="tablist" aria-label="Фильтр сценариев по системе">
          {categories.map((cat) => (
            <button
              type="button"
              role="tab"
              aria-selected={category === cat}
              key={cat}
              className={`underline-tab ${category === cat ? 'active' : ''}`}
              onClick={() => {
                setCategory(cat);
                const nextList = scenarios.filter((s) => cat === 'all' || s.category === cat);
                setSelectedId(nextList[0]?.id || null);
              }}
            >
              <span>{cat === 'all' ? 'Все системы' : cat}</span>
              <span className="underline-tab-count" aria-hidden="true">
                {cat === 'all'
                  ? scenarios.length
                  : scenarios.filter((s) => s.category === cat).length}
              </span>
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setPage('create')}>
          <UiIcon name="plus" size={16} />
          Перейти к планированию
        </button>
      </div>

      {/* Асимметричный master-detail: слева галерея с 3D-превью, справа крупная 3D-лаборатория сценария */}
      <div className="scenarios-master-layout">
        <div className="scenarios-index-col" aria-label="Каталог сценариев">
          {filtered.length > 0 ? (
            filtered.map((sc) => {
              const isSelected = activeScenario && activeScenario.id === sc.id;
              const media = SCENARIO_MEDIA[sc.id] || SCENARIO_MEDIA.rcp;
              return (
                <article
                  key={sc.id}
                  className={`surface-panel scenario-visual-card ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedId(sc.id)}
                >
                  <div className="scenario-thumb-wrap">
                    <img src={media.image} alt={sc.short} className="scenario-thumb-img" />
                  </div>
                  <div className="scenario-card-body">
                    <div className="scenario-index-top">
                      <span className="mono scenario-index-num">{sc.category}</span>
                      <StatusBadge type={sc.level === 'Сложная' ? 'warning' : 'info'}>
                        {sc.level}
                      </StatusBadge>
                    </div>
                    <h3>{sc.title}</h3>
                    <p>{sc.description}</p>
                    <div className="scenario-index-foot">
                      <span className="mono">Код: {sc.short}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPage('create');
                        }}
                      >
                        Использовать
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="empty-state">В выбранной категории сценариев не найдено.</div>
          )}
        </div>

        <section
          className="hud-stage scenario-study-canvas"
          aria-label="Инженерный паспорт выбранного сценария"
        >
          {activeScenario ? (
            <>
              <div className="surface-panel-head">
                <span className="surface-panel-title">
                  {`SCN-${String(scenarios.indexOf(activeScenario) + 1).padStart(2, '0')}: ${activeScenario.title}`}
                </span>
                <span className="scenario-level-text">
                  Сложность: {activeScenario.level}
                </span>
              </div>

              <div className="scenario-study-inner">
                <p className="scenario-study-objective">
                  {`Цель испытания: ${activeScenario.description}`}
                </p>

                <ScenarioFaultSimulator scenarioId={activeScenario.id} />

                <dl className="scenario-spec-strip">
                  <div>
                    <dt>Технологический узел</dt>
                    <dd>{activeScenario.category}</dd>
                  </div>
                  <div>
                    <dt>Обозначение в сводке</dt>
                    <dd>{activeScenario.short}</dd>
                  </div>
                  <div>
                    <dt>Уровень сложности</dt>
                    <dd>{activeScenario.level}</dd>
                  </div>
                  <div>
                    <dt>Режимы запуска</dt>
                    <dd>Тренировка / Экзамен</dd>
                  </div>
                </dl>

                <div className="scenario-study-foot">
                  <p>
                    Сценарий подключается при создании сессии. Оценка реакций оператора выполняется по
                    живой телеметрии модели ВВЭР-1200.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => setPage('create')}
                  >
                    <UiIcon name="play" size={16} />
                    Использовать в новой сессии
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">Выберите сценарий в каталоге слева.</div>
          )}
        </section>
      </div>
    </div>
  );
}
