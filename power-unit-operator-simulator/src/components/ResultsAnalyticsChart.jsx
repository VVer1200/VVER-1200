// Назначение файла: Интерактивная 3-режимная аналитическая диаграмма результатов в единой системе оформления графиков.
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

  const width = 500;
  const height = 236;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yForScore = (s) => padT + plotH * (1 - Math.max(0, Math.min(100, s)) / 100);
  const yPass = yForScore(75);
  const yAvg = yForScore(avg);

  const scores = items.map((r) => r.score);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const localAvg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

  const mins = items.map((r) => parseDurationMin(r.time));
  const minT = Math.max(0, Math.floor(Math.min(...mins) - 3));
  const maxT = Math.ceil(Math.max(...mins) + 3);
  const spanT = Math.max(1, maxT - minT);

  const activeId = hoverId !== null ? hoverId : selectedId;
  const activeItem = items.find((r) => r.id === activeId) || null;

  const barGradId = (score) =>
    score >= 85 ? 'url(#barOkGrad)' : score < 80 ? 'url(#barWarnGrad)' : 'url(#barCyanGrad)';
  const pointColor = (score) =>
    score >= 85 ? '#22c58b' : score < 80 ? '#eab308' : '#38c8ff';

  const trainingRows = items.filter((r) => r.mode === 'Тренировка');
  const examRows = items.filter((r) => r.mode === 'Экзамен');
  const avgOf = (arr) =>
    arr.length ? Math.round(arr.reduce((s, x) => s + x.score, 0) / arr.length) : 0;
  const modeSummary = [
    { label: 'Тренировка', count: trainingRows.length, avg: avgOf(trainingRows), fill: 'url(#barCyanGrad)' },
    { label: 'Экзамен', count: examRows.length, avg: avgOf(examRows), fill: 'url(#barBlueGrad)' }
  ];

  return (
    <div className="vver-chart-card results-chart-card">
      <div className="vver-chart-header">
        <div className="vver-chart-title-block">
          <span className="vver-chart-label">Аналитика оценок и длительности</span>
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
        </div>

        <div className="vver-chart-meta">
          <span className="vver-chart-source">Зачёт 75%</span>
          <span className="vver-chart-range">Выборка: {items.length} смен</span>
        </div>
      </div>

      <div className="vver-chart-svg-frame">
        <svg
          className="results-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Интерактивная диаграмма результатов учебных сессий"
        >
          <defs>
            <linearGradient id="barOkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c58b" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#0f5f47" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="barCyanGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38c8ff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#1b5485" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="barBlueGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#49dfdf" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#1c6496" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="barWarnGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#eab308" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#7a5b08" stopOpacity="0.65" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width={width} height={height} fill="var(--bg-chart-plot)" />

          {[0, 25, 50, 75, 100].map((tick) => {
            const y = yForScore(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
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
            stroke="#eab308"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            opacity="0.72"
          />

          {chartType !== 'modes' && (
            <line
              x1={padL}
              y1={yAvg}
              x2={width - padR}
              y2={yAvg}
              stroke="#38c8ff"
              strokeWidth="1.2"
              strokeDasharray="2 4"
              opacity="0.78"
            />
          )}

          {chartType === 'bars' &&
            items.map((r, idx) => {
              const slotW = plotW / items.length;
              const barW = Math.min(48, slotW * 0.5);
              const x = padL + idx * slotW + (slotW - barW) / 2;
              const y = yForScore(r.score);
              const h = padT + plotH - y;
              const isSelected = selectedId === r.id;
              const isHover = hoverId === r.id;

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
                    rx="5"
                    fill={barGradId(r.score)}
                    opacity={isSelected || isHover ? 1 : 0.82}
                    stroke={isSelected ? 'var(--chart-text-primary)' : 'none'}
                    strokeWidth="1.6"
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="11.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                    fill="var(--chart-text-primary)"
                  >
                    {r.score}%
                  </text>
                  <text
                    x={x + barW / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill="var(--chart-axis)"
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
                const color = pointColor(r.score);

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
                          stroke="rgba(232, 243, 255, 0.45)"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                        />
                        <circle cx={cx} cy={cy} r="13" fill={color} opacity="0.2" />
                      </>
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected || isHover ? 7.5 : 6.2}
                      fill={color}
                      stroke="var(--bg-chart-tooltip)"
                      strokeWidth="1.8"
                    />
                    <text
                      x={cx}
                      y={cy - 11}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                      fontWeight="600"
                      fill="var(--chart-text-primary)"
                    >
                      #{idx + 1} ({r.score}%)
                    </text>
                  </g>
                );
              })}
              <text x={padL} y={height - 10} fontSize="11" fontFamily="var(--font-mono)" fill="var(--chart-axis)">
                {minT} мин
              </text>
              <text x={padL + plotW / 2} y={height - 10} textAnchor="middle" fontSize="11" fill="var(--chart-axis)">
                Длительность сессии (мин)
              </text>
              <text x={width - padR} y={height - 10} textAnchor="end" fontSize="11" fontFamily="var(--font-mono)" fill="var(--chart-axis)">
                {maxT} мин
              </text>
            </>
          )}

          {chartType === 'modes' &&
            modeSummary.map((m, idx) => {
              const slotW = plotW / 2;
              const barW = 76;
              const x = padL + idx * slotW + (slotW - barW) / 2;
              const y = yForScore(m.avg);
              const h = padT + plotH - y;
              return (
                <g key={m.label}>
                  <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx="6" fill={m.fill} />
                  <text
                    x={x + barW / 2}
                    y={y - 7}
                    textAnchor="middle"
                    fontSize="12"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                    fill="var(--chart-text-primary)"
                  >
                    {m.avg}%
                  </text>
                  <text
                    x={x + barW / 2}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="11.5"
                    fill="var(--chart-axis)"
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
            <b className="mono" style={{ color: '#38c8ff' }}>{activeItem.scoreText}</b>
          </span>
        ) : (
          <span>Наведите или нажмите на столбец/точку для синхронной детализации в архиве.</span>
        )}
      </div>

      <div className="vver-chart-footer">
        <div className="vver-chart-stat">
          <span>Минимум</span>
          <strong className="mono">{minScore}%</strong>
        </div>
        <div className="vver-chart-stat">
          <span>Максимум</span>
          <strong className="mono">{maxScore}%</strong>
        </div>
        <div className="vver-chart-stat">
          <span>Среднее</span>
          <strong className="mono">{localAvg}%</strong>
        </div>
      </div>
    </div>
  );
}
