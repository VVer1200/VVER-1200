// Назначение файла: Интерактивная 3-режимная аналитическая SVG-диаграмма результатов сессий.
import React, { useState } from 'react';

function parseDurationMin(timeStr) {
  const parts = String(timeStr || '0:0').split(':').map(Number);
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return parts[0] + parts[1] / 60;
  }
  return 25;
}

export default function ResultsAnalyticsChart({
  items = [],
  avg = 0,
  selectedId = null,
  onSelect
}) {
  const [chartType, setChartType] = useState('bars'); // 'bars' | 'scatter' | 'modes'
  const [hoverId, setHoverId] = useState(null);

  if (!items.length) {
    return <div className="empty-state">Нет данных для построения диаграммы.</div>;
  }

  const width = 460;
  const height = 224;
  const padL = 42;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yForScore = (s) => padT + plotH * (1 - Math.max(0, Math.min(100, s)) / 100);
  const yPass = yForScore(75);
  const yAvg = yForScore(avg);

  const mins = items.map((r) => parseDurationMin(r.time));
  const minT = Math.max(0, Math.floor(Math.min(...mins) - 3));
  const maxT = Math.ceil(Math.max(...mins) + 3);
  const spanT = Math.max(1, maxT - minT);

  const activeId = hoverId !== null ? hoverId : selectedId;
  const activeItem = items.find((r) => r.id === activeId) || null;

  const scoreColor = (score) =>
    score >= 85 ? 'var(--status-ok)' : score < 80 ? 'var(--status-warn)' : 'var(--telemetry)';

  const trainingRows = items.filter((r) => r.mode === 'Тренировка');
  const examRows = items.filter((r) => r.mode === 'Экзамен');
  const avgOf = (arr) =>
    arr.length ? Math.round(arr.reduce((s, x) => s + x.score, 0) / arr.length) : 0;
  const modeSummary = [
    { label: 'Тренировка', count: trainingRows.length, avg: avgOf(trainingRows), color: 'var(--telemetry)' },
    { label: 'Экзамен', count: examRows.length, avg: avgOf(examRows), color: 'var(--accent)' }
  ];

  return (
    <div className="results-analytics">
      <div className="results-chart-toolbar">
        <div className="segmented" role="tablist" aria-label="Вид диаграммы оценок">
          {[
            ['bars', 'Профиль'],
            ['scatter', 'Время × балл'],
            ['modes', 'Режимы']
          ].map(([id, label]) => (
            <button
              type="button"
              role="tab"
              aria-selected={chartType === id}
              key={id}
              className={`segmented-btn ${chartType === id ? 'selected' : ''}`}
              onClick={() => setChartType(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Зачёт 75% · Ср. {avg}%
        </span>
      </div>

      <div className="mimic-canvas-wrap">
        <svg
          className="results-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Интерактивная диаграмма результатов учебных сессий"
        >
          <rect x="0" y="0" width={width} height={height} fill="var(--bg-blueprint)" />

          {[0, 25, 50, 75, 100].map((tick) => {
            const y = yForScore(tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="var(--chart-grid)" strokeWidth="1" />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                  fill="var(--chart-axis)"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          <line
            x1={padL}
            y1={yPass}
            x2={width - padR}
            y2={yPass}
            stroke="var(--status-warn)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            opacity="0.7"
          />

          {chartType !== 'modes' && (
            <line
              x1={padL}
              y1={yAvg}
              x2={width - padR}
              y2={yAvg}
              stroke="var(--accent)"
              strokeWidth="1.2"
              strokeDasharray="2 3"
              opacity="0.75"
            />
          )}

          {chartType === 'bars' &&
            items.map((r, idx) => {
              const slotW = plotW / items.length;
              const barW = Math.min(44, slotW * 0.52);
              const x = padL + idx * slotW + (slotW - barW) / 2;
              const y = yForScore(r.score);
              const h = padT + plotH - y;
              const isSelected = selectedId === r.id;
              const isHover = hoverId === r.id;
              const color = scoreColor(r.score);

              return (
                <g
                  key={r.id}
                  className="chart-interactive-item"
                  onClick={() => onSelect && onSelect(isSelected ? null : r.id)}
                  onMouseEnter={() => setHoverId(r.id)}
                  onMouseLeave={() => setHoverId(null)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(2, h)}
                    rx="3"
                    fill={color}
                    opacity={isSelected || isHover ? 1 : 0.78}
                    stroke={isSelected ? 'var(--text-primary)' : 'none'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                    fill="var(--text-primary)"
                  >
                    {r.score}%
                  </text>
                  <text
                    x={x + barW / 2}
                    y={height - 12}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fill="var(--text-muted)"
                  >
                    #{idx + 1} · {r.date.slice(0, 5)}
                  </text>
                </g>
              );
            })}

          {chartType === 'scatter' && (
            <>
              {items.map((r, idx) => {
                const tMin = parseDurationMin(r.time);
                const cx = padL + ((tMin - minT) / spanT) * plotW;
                const cy = yForScore(r.score);
                const isSelected = selectedId === r.id;
                const isHover = hoverId === r.id;
                const color = scoreColor(r.score);

                return (
                  <g
                    key={r.id}
                    className="chart-interactive-item"
                    onClick={() => onSelect && onSelect(isSelected ? null : r.id)}
                    onMouseEnter={() => setHoverId(r.id)}
                    onMouseLeave={() => setHoverId(null)}
                  >
                    {(isSelected || isHover) && (
                      <>
                        <line
                          x1={cx}
                          y1={padT}
                          x2={cx}
                          y2={padT + plotH}
                          stroke={color}
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          opacity="0.55"
                        />
                        <circle cx={cx} cy={cy} r="13" fill={color} opacity="0.18" />
                      </>
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected || isHover ? 7 : 6}
                      fill={color}
                      stroke="var(--bg-app)"
                      strokeWidth="1.6"
                    />
                    <text
                      x={cx}
                      y={cy - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fontWeight="600"
                      fill="var(--text-primary)"
                    >
                      #{idx + 1} ({r.score}%)
                    </text>
                  </g>
                );
              })}
              <text x={padL} y={height - 10} fontSize="10" fontFamily="var(--font-mono)" fill="var(--text-muted)">
                {minT} мин
              </text>
              <text x={padL + plotW / 2} y={height - 10} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
                Длительность сессии (мин)
              </text>
              <text x={width - padR} y={height - 10} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--text-muted)">
                {maxT} мин
              </text>
            </>
          )}

          {chartType === 'modes' &&
            modeSummary.map((m, idx) => {
              const slotW = plotW / 2;
              const barW = 72;
              const x = padL + idx * slotW + (slotW - barW) / 2;
              const y = yForScore(m.avg);
              const h = padT + plotH - y;
              return (
                <g key={m.label}>
                  <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="4" fill={m.color} opacity="0.85" />
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                    fill="var(--text-primary)"
                  >
                    {m.avg}%
                  </text>
                  <text
                    x={x + barW / 2}
                    y={height - 12}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="var(--text-secondary)"
                  >
                    {m.label} ({m.count})
                  </text>
                </g>
              );
            })}
        </svg>
      </div>

      <div className="results-chart-caption">
        {activeItem ? (
          <span>
            <b>{`${activeItem.operator} · ${activeItem.scenario}`}</b> ({activeItem.mode},{' '}
            <span className="mono">{activeItem.time}</span>) —{' '}
            <b className="mono">{activeItem.scoreText}</b>
          </span>
        ) : (
          <span>Наведите или нажмите на столбец/точку графика для синхронной детализации.</span>
        )}
      </div>
    </div>
  );
}
