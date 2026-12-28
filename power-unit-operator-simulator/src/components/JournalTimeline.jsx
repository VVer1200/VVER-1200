// Назначение файла: Интерактивная инженерная временная шкала событий журнала (4 дорожки источников).
import React, { useState } from 'react';
import { typeLabel } from '../utils/formatters';

const LANES = [
  { id: 'alarm', label: 'Сигнализация', y: 24, color: 'var(--status-danger)' },
  { id: 'instructor', label: 'Инструктор', y: 50, color: 'var(--accent)' },
  { id: 'student', label: 'Оператор', y: 76, color: 'var(--status-ok)' },
  { id: 'system', label: 'Система', y: 102, color: 'var(--status-neutral)' }
];

export default function JournalTimeline({ rows = [], selectedIdx = null, onSelect }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!rows.length) {
    return null;
  }

  const width = 1080;
  const height = 132;
  const padL = 112;
  const padR = 28;
  const plotW = width - padL - padR;

  // Раскладываем события хронологически слева направо
  const count = rows.length;
  const xFor = (idx) => {
    if (count === 1) return padL + plotW / 2;
    return padL + (idx / (count - 1)) * plotW;
  };

  const activeIdx = hoveredIdx !== null ? hoveredIdx : selectedIdx;
  const activeEvent = activeIdx !== null && rows[activeIdx] ? rows[activeIdx] : null;

  return (
    <div className="journal-timeline">
      <div className="journal-timeline-head">
        <span>Временная диаграмма событий ({rows.length})</span>
        <span className="journal-timeline-hint">
          {activeEvent
            ? `${activeEvent.time} · ${typeLabel(activeEvent.type)} — ${activeEvent.text}`
            : 'Нажмите на маркер на дорожке для перехода к записи в таблице'}
        </span>
      </div>

      <div className="mimic-canvas-wrap">
        <svg
          className="journal-timeline-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Временная шкала событий смены по категориям"
        >
          <rect x="0" y="0" width={width} height={height} fill="var(--bg-blueprint)" />

          {/* Дорожки источников */}
          {LANES.map((lane) => (
            <g key={lane.id}>
              <text x="12" y={lane.y + 4} className="svg-mini-label">
                {lane.label}
              </text>
              <line
                x1={padL}
                y1={lane.y}
                x2={width - padR}
                y2={lane.y}
                stroke="var(--chart-grid)"
                strokeWidth="1"
              />
            </g>
          ))}

          {/* Соединительная хронологическая линия */}
          {rows.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="1"
              strokeDasharray="3 3"
              points={rows
                .map((ev, idx) => {
                  const lane = LANES.find((l) => l.id === ev.type) || LANES[3];
                  return `${xFor(idx).toFixed(1)},${lane.y}`;
                })
                .join(' ')}
            />
          )}

          {/* Интерактивные маркеры событий */}
          {rows.map((ev, idx) => {
            const lane = LANES.find((l) => l.id === ev.type) || LANES[3];
            const cx = xFor(idx);
            const isSelected = selectedIdx === idx;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={`${ev.time}-${idx}`}
                className="timeline-marker"
                onClick={() => onSelect && onSelect(isSelected ? null : idx)}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {(isSelected || isHovered) && (
                  <>
                    <line
                      x1={cx}
                      y1="8"
                      x2={cx}
                      y2={height - 10}
                      stroke={lane.color}
                      strokeWidth="1"
                      opacity="0.45"
                    />
                    <circle cx={cx} cy={lane.y} r="10" fill={lane.color} opacity="0.18" />
                  </>
                )}
                {ev.type === 'alarm' ? (
                  <polygon
                    points={`${cx},${lane.y - 6.5} ${cx + 6.5},${lane.y + 5.5} ${cx - 6.5},${lane.y + 5.5}`}
                    fill={lane.color}
                    stroke="var(--bg-blueprint)"
                    strokeWidth="1.2"
                  />
                ) : ev.type === 'instructor' ? (
                  <polygon
                    points={`${cx},${lane.y - 6} ${cx + 6},${lane.y} ${cx},${lane.y + 6} ${cx - 6},${lane.y}`}
                    fill={lane.color}
                    stroke="var(--bg-blueprint)"
                    strokeWidth="1.2"
                  />
                ) : ev.type === 'system' ? (
                  <rect
                    x={cx - 4.5}
                    y={lane.y - 4.5}
                    width="9"
                    height="9"
                    rx="1.5"
                    fill={lane.color}
                    stroke="var(--bg-blueprint)"
                    strokeWidth="1.2"
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={lane.y}
                    r={isSelected || isHovered ? 6 : 5}
                    fill={lane.color}
                    stroke="var(--bg-blueprint)"
                    strokeWidth="1.4"
                  />
                )}
              </g>
            );
          })}

          {/* Временные границы оси */}
          <text x={padL} y={height - 4} className="svg-pipe-caption" style={{ fontSize: '9.5px' }}>
            {rows[0]?.time}
          </text>
          {rows.length > 1 && (
            <text
              x={width - padR}
              y={height - 4}
              textAnchor="end"
              className="svg-pipe-caption"
              style={{ fontSize: '9.5px' }}
            >
              {rows[rows.length - 1]?.time}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}
