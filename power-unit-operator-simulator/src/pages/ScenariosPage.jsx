// Назначение файла: Рабочее пространство библиотеки сценариев в компоновке master-detail.
import React, { useState } from 'react';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
import ScenarioFaultSimulator from '../components/ScenarioFaultSimulator';
import UiIcon from '../components/UiIcon';

export default function ScenariosPage({ scenarios = [], setPage }) {
  const [category, setCategory] = useState('all');
  const [selectedId, setSelectedId] = useState(scenarios[0]?.id || null);

  const categories = ['all', ...new Set(scenarios.map((s) => s.category))];
  const filtered = scenarios.filter((s) => category === 'all' || s.category === category);
  const activeScenario =
    filtered.find((s) => s.id === selectedId) || filtered[0] || scenarios[0] || null;

  return (
    <div className="page-stack">
      <div className="scenarios-toolbar">
        <div className="segmented" role="tablist" aria-label="Фильтр сценариев по системе">
          {categories.map((cat) => (
            <button
              type="button"
              role="tab"
              aria-selected={category === cat}
              key={cat}
              className={`segmented-btn ${category === cat ? 'selected' : ''}`}
              onClick={() => {
                setCategory(cat);
                const nextList = scenarios.filter((s) => cat === 'all' || s.category === cat);
                setSelectedId(nextList[0]?.id || null);
              }}
            >
              <span>{cat === 'all' ? 'Все системы' : cat}</span>
              <span className="segmented-count" aria-hidden="true">
                {cat === 'all'
                  ? scenarios.length
                  : scenarios.filter((s) => s.category === cat).length}
              </span>
            </button>
          ))}
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setPage('create')}>
          <UiIcon name="plus" size={15} />
          Перейти к планированию
        </button>
      </div>

      <div className="scenarios-master-detail">
        <Panel
          title="Каталог учебных ситуаций"
          subtitle={`Отображено: ${filtered.length} из ${scenarios.length}`}
          flush
        >
          {filtered.length > 0 ? (
            filtered.map((sc) => {
              const globalIdx = scenarios.indexOf(sc) + 1;
              const isSelected = activeScenario && activeScenario.id === sc.id;
              return (
                <article
                  key={sc.id}
                  className={`scenario-list-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedId(sc.id)}
                >
                  <div className="scenario-list-head">
                    <span className="scenario-list-code">
                      SCN-{String(globalIdx).padStart(2, '0')} · {sc.category}
                    </span>
                    <StatusBadge type={sc.level === 'Сложная' ? 'warning' : 'neutral'}>
                      {sc.level}
                    </StatusBadge>
                  </div>
                  <h3>{sc.title}</h3>
                  <p>{sc.description}</p>
                  <div className="scenario-list-foot">
                    <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      Краткий код: {sc.short}
                    </span>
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
                </article>
              );
            })
          ) : (
            <div className="empty-state">В выбранной категории сценариев не найдено.</div>
          )}
        </Panel>

        <div className="scenario-detail-panel">
          <Panel
            title="Паспорт выбранного сценария"
            meta={
              activeScenario ? (
                <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  ID: {activeScenario.id.toUpperCase()}
                </span>
              ) : null
            }
            flush
          >
            {activeScenario ? (
              <div className="scenario-detail-body">
                <div>
                  <StatusBadge type={activeScenario.level === 'Сложная' ? 'warning' : 'neutral'}>
                    Сложность: {activeScenario.level}
                  </StatusBadge>
                </div>

                <h3>
                  {`SCN-${String(scenarios.indexOf(activeScenario) + 1).padStart(2, '0')}: ${activeScenario.title}`}
                </h3>
                <p className="scenario-detail-desc">
                  {`Цель испытания: ${activeScenario.description}`}
                </p>

                <ScenarioFaultSimulator scenarioId={activeScenario.id} />

                <dl className="scenario-kv-grid">
                  <div className="scenario-kv">
                    <dt>Технологический узел</dt>
                    <dd>{activeScenario.category}</dd>
                  </div>
                  <div className="scenario-kv">
                    <dt>Обозначение в сводке</dt>
                    <dd>{activeScenario.short}</dd>
                  </div>
                  <div className="scenario-kv">
                    <dt>Уровень сложности</dt>
                    <dd>{activeScenario.level}</dd>
                  </div>
                  <div className="scenario-kv">
                    <dt>Применение</dt>
                    <dd>Тренировка / Экзамен</dd>
                  </div>
                </dl>

                <div className="spec-note">
                  <UiIcon name="info" size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>
                    Сценарий выбирается на экране планирования учебной сессии. Оценка реакций
                    оператора выполняется по телеметрии подключённого сервера модели ВВЭР-1200.
                  </span>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-wide"
                  onClick={() => setPage('create')}
                >
                  <UiIcon name="play" size={15} />
                  Использовать в новой сессии
                </button>
              </div>
            ) : (
              <div className="empty-state">Выберите сценарий в списке слева для просмотра паспорта.</div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
