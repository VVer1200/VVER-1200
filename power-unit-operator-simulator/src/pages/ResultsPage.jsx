// Назначение файла: Аналитический экран результатов с асимметричной иерархией показателей и интерактивными графиками.
import React, { useMemo, useState } from 'react';
import StatusBadge from '../components/StatusBadge';
import ResultsAnalyticsChart from '../components/ResultsAnalyticsChart';
import UiIcon from '../components/UiIcon';

export default function ResultsPage({ rows = [] }) {
  const [mode, setMode] = useState('all');
  const [selected, setSelected] = useState(null);
  const [sort, setSort] = useState('date');

  const parsed = useMemo(
    () =>
      rows.map((r, i) => ({
        id: i,
        date: r[0],
        operator: r[1],
        scenario: r[2],
        mode: r[3],
        difficulty: r[4],
        score: parseFloat(r[5]) || 0,
        scoreText: r[5],
        time: r[6]
      })),
    [rows]
  );

  const visible = useMemo(
    () =>
      parsed
        .filter((r) => mode === 'all' || r.mode === mode)
        .sort((a, b) => (sort === 'score' ? b.score - a.score : a.id - b.id)),
    [parsed, mode, sort]
  );

  const avg = parsed.length
    ? Math.round(parsed.reduce((acc, r) => acc + r.score, 0) / parsed.length)
    : 0;
  const best = parsed.length ? Math.max(...parsed.map((r) => r.score)) : 0;
  const examCount = parsed.filter((r) => r.mode === 'Экзамен').length;
  const active = parsed.find((r) => r.id === selected) || null;

  return (
    <div className="results-studio">
      {/* Асимметричная полоса показателей (ведущий крупный индекс + второстепенный стек, НЕ 4 одинаковые карточки) */}
      <section className="results-hero-band" aria-label="Сводные показатели архива">
        <div className="results-lead-stat">
          <span className="results-stat-kicker">СРЕДНЯЯ ОЦЕНКА</span>
          <div className="results-lead-row">
            <strong className="tabular">{avg}%</strong>
            <span className="results-lead-note">порог зачёта 75% · по всем сессиям архива</span>
          </div>
          <div className="results-lead-bar" aria-hidden="true">
            <span className="results-lead-ref" />
            <i style={{ width: `${Math.min(100, avg)}%` }} />
          </div>
        </div>

        <div className="results-secondary-stats">
          <div className="results-sec-item">
            <span className="results-stat-kicker">ВСЕГО СЕССИЙ</span>
            <strong className="tabular">{parsed.length}</strong>
            <small>Записей в архиве</small>
          </div>
          <div className="results-sec-item">
            <span className="results-stat-kicker">ЭКЗАМЕНОВ</span>
            <strong className="tabular">{examCount}</strong>
            <small>Контрольных проверок</small>
          </div>
          <div className="results-sec-item">
            <span className="results-stat-kicker">ЛУЧШИЙ РЕЗУЛЬТАТ</span>
            <strong className="tabular" style={{ color: 'var(--status-ok)' }}>
              {best}%
            </strong>
            <small>Максимальный балл</small>
          </div>
        </div>
      </section>

      {/* Взаимосвязанное рабочее пространство: Архив слева + Аналитика и детализация справа */}
      <div className="results-workspace">
        <section className="results-archive-col">
          <div className="results-archive-head">
            <div>
              <h2>Архив тренировок и экзаменов</h2>
              <p>Выберите строку или элемент на диаграмме для просмотра параметров прохождения</p>
            </div>
            <div className="results-archive-filters">
              <select
                className="select"
                style={{ height: '34px' }}
                aria-label="Фильтр по режиму"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="all">Все режимы</option>
                <option value="Тренировка">Тренировка</option>
                <option value="Экзамен">Экзамен</option>
              </select>
              <select
                className="select"
                style={{ height: '34px' }}
                aria-label="Сортировка"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="date">По дате</option>
                <option value="score">По оценке</option>
              </select>
            </div>
          </div>

          <div className="journal-table-surface">
            {visible.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Оператор</th>
                      <th>Сценарий</th>
                      <th>Режим</th>
                      <th>Время</th>
                      <th>Результат</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr
                        key={r.id}
                        className={`clickable ${selected === r.id ? 'selected' : ''}`}
                        onClick={() => setSelected(selected === r.id ? null : r.id)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelected(selected === r.id ? null : r.id);
                          }
                        }}
                      >
                        <td className="mono" style={{ color: 'var(--text-secondary)', fontSize: '13px' }}>
                          {r.date}
                        </td>
                        <td>
                          <strong>{r.operator}</strong>
                        </td>
                        <td>{r.scenario}</td>
                        <td>
                          <StatusBadge type={r.mode === 'Экзамен' ? 'warning' : 'neutral'}>
                            {r.mode}
                          </StatusBadge>
                        </td>
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                          {r.time}
                        </td>
                        <td>
                          <div className="score-bar-cell">
                            <span className="mono" style={{ fontWeight: 600, minWidth: '40px' }}>
                              {r.scoreText}
                            </span>
                            <span className="score-bar-track" aria-hidden="true">
                              <span
                                className={`score-bar-fill ${r.score >= 85 ? 'high' : r.score < 80 ? 'mid' : ''}`}
                                style={{ width: `${Math.min(100, Math.max(0, r.score))}%` }}
                              />
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">Записей, соответствующих выбранному фильтру, нет.</div>
            )}
          </div>
        </section>

        <aside className="results-analytics-col">
          <div className="analytics-sheet">
            <div className="analytics-sheet-head">
              <h3>Аналитика оценок</h3>
              <p>Интерактивное сравнение прохождений и длительности</p>
            </div>
            <ResultsAnalyticsChart
              items={visible}
              avg={avg}
              selectedId={selected}
              onSelect={setSelected}
            />
          </div>

          {active && (
            <div className="analytics-detail-sheet">
              <div className="analytics-detail-top">
                <div>
                  <span className="command-col-kicker">Выбранная сессия</span>
                  <h4>{active.operator}</h4>
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setSelected(null)}
                  aria-label="Закрыть подробности"
                >
                  <UiIcon name="x" size={15} />
                </button>
              </div>
              <dl className="blueprint-kv">
                <div>
                  <dt>Сценарий</dt>
                  <dd>{active.scenario}</dd>
                </div>
                <div>
                  <dt>Режим / сложность</dt>
                  <dd>
                    {active.mode} · {active.difficulty}
                  </dd>
                </div>
                <div>
                  <dt>Дата и время</dt>
                  <dd className="mono">
                    {active.date} · {active.time}
                  </dd>
                </div>
                <div>
                  <dt>Итог</dt>
                  <dd className="mono" style={{ color: 'var(--status-ok)', fontWeight: 700 }}>
                    {active.scoreText}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
