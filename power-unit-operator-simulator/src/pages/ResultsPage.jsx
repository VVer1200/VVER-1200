// Назначение файла: Аналитика и архив результатов тренировок и экзаменов.
import React, { useMemo, useState } from 'react';
import Panel from '../components/Panel';
import StatusBadge from '../components/StatusBadge';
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
    <div className="page-stack">
      <section className="summary-strip" aria-label="Сводные показатели архива">
        <div className="summary-strip-item">
          <span className="summary-strip-label">ВСЕГО СЕССИЙ</span>
          <span className="summary-strip-value">{parsed.length}</span>
          <span className="summary-strip-sub">Записей в локальном архиве</span>
        </div>
        <div className="summary-strip-item">
          <span className="summary-strip-label">СРЕДНЯЯ ОЦЕНКА</span>
          <span className="summary-strip-value">{avg}%</span>
          <span className="summary-strip-sub">По всем завершённым сессиям</span>
        </div>
        <div className="summary-strip-item">
          <span className="summary-strip-label">ЭКЗАМЕНОВ</span>
          <span className="summary-strip-value">{examCount}</span>
          <span className="summary-strip-sub">Из {parsed.length} прохождений</span>
        </div>
        <div className="summary-strip-item">
          <span className="summary-strip-label">ЛУЧШИЙ РЕЗУЛЬТАТ</span>
          <span className="summary-strip-value">{best}%</span>
          <span className="summary-strip-sub">Максимальный балл в архиве</span>
        </div>
      </section>

      <div className="results-grid">
        <Panel
          title="Архив тренировок и экзаменов"
          subtitle="Нажмите на строку для просмотра параметров сессии"
          meta={
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <select
                className="select"
                style={{ height: '30px', fontSize: '12px' }}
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
                style={{ height: '30px', fontSize: '12px' }}
                aria-label="Сортировка"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="date">По дате</option>
                <option value="score">По оценке</option>
              </select>
            </div>
          }
          flush
        >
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
            </div>
          ) : (
            <div className="empty-state">Записей, соответствующих выбранному фильтру, нет.</div>
          )}
        </Panel>

        <div className="dashboard-col">
          <Panel
            title="Сравнение оценок"
            subtitle="Ориентир зачёта: 75%"
          >
            {visible.length > 0 ? (
              <div className="results-chart-list">
                {visible.map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    className={`results-chart-row ${selected === r.id ? 'selected' : ''}`}
                    onClick={() => setSelected(selected === r.id ? null : r.id)}
                  >
                    <div className="results-chart-meta">
                      <strong>
                        {r.operator} — {r.scenario}
                      </strong>
                      <span className="mono">{r.scoreText}</span>
                    </div>
                    <div className="results-chart-meta">
                      <span>{r.mode} · {r.difficulty}</span>
                      <span className="mono">{r.time}</span>
                    </div>
                    <div className="results-chart-track">
                      <span className="results-chart-ref" title="Ориентир 75%" />
                      <div
                        className={`results-chart-fill ${r.score >= 85 ? 'high' : r.score < 80 ? 'mid' : ''}`}
                        style={{ width: `${Math.min(100, Math.max(0, r.score))}%` }}
                      />
                    </div>
                  </button>
                ))}
                <div className="results-chart-axis">
                  <span>0%</span>
                  <span>50%</span>
                  <span>75%</span>
                  <span>100%</span>
                </div>
              </div>
            ) : (
              <div className="empty-state">Нет данных для построения диаграммы.</div>
            )}
          </Panel>

          {active && (
            <Panel
              title="Детализация сессии"
              meta={
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setSelected(null)}
                  aria-label="Закрыть подробности"
                >
                  <UiIcon name="x" size={15} />
                </button>
              }
              flush
            >
              <div className="dossier-list">
                <div className="dossier-row">
                  <span>Оператор</span>
                  <strong>{active.operator}</strong>
                </div>
                <div className="dossier-row">
                  <span>Сценарий</span>
                  <strong>{active.scenario}</strong>
                </div>
                <div className="dossier-row">
                  <span>Режим / сложность</span>
                  <strong>
                    {active.mode} · {active.difficulty}
                  </strong>
                </div>
                <div className="dossier-row">
                  <span>Дата проведения</span>
                  <strong className="mono">{active.date}</strong>
                </div>
                <div className="dossier-row">
                  <span>Длительность</span>
                  <strong className="mono">{active.time}</strong>
                </div>
                <div className="dossier-row">
                  <span>Итоговый результат</span>
                  <strong className="mono" style={{ color: 'var(--status-ok)' }}>
                    {active.scoreText}
                  </strong>
                </div>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
