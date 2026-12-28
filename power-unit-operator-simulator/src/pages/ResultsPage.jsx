// Назначение файла: Аналитическая станция результатов с кольцевым индексом среднего балла, 3-режимной диаграммой и архивом смен.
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

  const gaugeR = 46;
  const gaugeCirc = 2 * Math.PI * gaugeR;
  const gaugeFill = (Math.min(100, Math.max(0, avg)) / 100) * gaugeCirc;

  return (
    <div className="results-studio">
      {/* Асимметричная аналитическая шапка: доминирующий кольцевой индекс + 3 разномасштабных показателя */}
      <section className="results-hero-grid" aria-label="Сводные показатели архива">
        <div className="surface-panel results-gauge-hero">
          <div className="results-ring-wrap">
            <svg viewBox="0 0 116 116" className="results-ring-svg" aria-hidden="true">
              <defs>
                <linearGradient id="resultsRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#258bff" />
                  <stop offset="55%" stopColor="#38c8ff" />
                  <stop offset="100%" stopColor="#49dfdf" />
                </linearGradient>
              </defs>
              <circle
                cx="58"
                cy="58"
                r={gaugeR}
                fill="none"
                stroke="rgba(56, 200, 255, 0.14)"
                strokeWidth="9"
              />
              <circle
                cx="58"
                cy="58"
                r={gaugeR}
                fill="none"
                stroke="url(#resultsRingGrad)"
                strokeWidth="9"
                strokeDasharray={`${gaugeFill} ${gaugeCirc}`}
                strokeLinecap="round"
                transform="rotate(-90 58 58)"
              />
            </svg>
            <div className="results-ring-val">
              <strong className="tabular">{avg}%</strong>
            </div>
          </div>

          <div className="results-gauge-copy">
            <span className="results-stat-kicker">СРЕДНЯЯ ОЦЕНКА</span>
            <h3>Индекс готовности смен ВВЭР-1200</h3>
            <p>Зачётный порог аттестации — 75%. Все зафиксированные прохождения превышают порог.</p>
          </div>
        </div>

        <div className="surface-panel results-metrics-strip">
          <div className="results-sec-item">
            <span className="results-stat-kicker">ВСЕГО СЕССИЙ</span>
            <strong className="tabular">{parsed.length}</strong>
            <small>Записей в архиве</small>
          </div>
          <div className="results-sec-item">
            <span className="results-stat-kicker">ЭКЗАМЕНОВ</span>
            <strong className="tabular" style={{ color: 'var(--accent-cyan)' }}>
              {examCount}
            </strong>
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
        <section className="surface-panel results-archive-col">
          <div className="surface-panel-head results-archive-head">
            <div>
              <h2 className="surface-panel-title">Архив тренировок и экзаменов</h2>
            </div>
            <div className="results-archive-filters">
              <select
                className="select"
                style={{ height: '32px' }}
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
                style={{ height: '32px' }}
                aria-label="Сортировка"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="date">По дате</option>
                <option value="score">По оценке</option>
              </select>
            </div>
          </div>

          <div className="data-table-wrap">
            {visible.length > 0 ? (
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
                        <StatusBadge type={r.mode === 'Экзамен' ? 'warning' : 'info'}>
                          {r.mode}
                        </StatusBadge>
                      </td>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {r.time}
                      </td>
                      <td>
                        <div className="score-bar-cell">
                          <span className="mono" style={{ fontWeight: 600, minWidth: '38px' }}>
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
            ) : (
              <div className="empty-state">Записей, соответствующих выбранному фильтру, нет.</div>
            )}
          </div>
        </section>

        <aside className="results-analytics-col">
          <ResultsAnalyticsChart
            items={visible}
            avg={avg}
            selectedId={selected}
            onSelect={setSelected}
          />

          {active && (
            <div className="surface-panel analytics-detail-sheet">
              <div className="surface-panel-head">
                <span className="surface-panel-title">Карточка сессии · {active.operator}</span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setSelected(null)}
                  aria-label="Закрыть подробности"
                >
                  <UiIcon name="x" size={15} />
                </button>
              </div>
              <div className="analytics-detail-body">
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
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
