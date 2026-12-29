// Назначение файла: Event Trace Explorer — обзорная шкала плотности, 4-дорожечная шкала по фактическому времени и кластеризация близких событий.
import React, { useEffect, useMemo, useState } from 'react';
import { typeLabel } from '../utils/formatters';

const LANES = [
  { id: 'alarm', label: 'Сигнализация', color: '#f04b5a' },
  { id: 'instructor', label: 'Инструктор', color: '#eab308' },
  { id: 'student', label: 'Оператор', color: '#38c8ff' },
  { id: 'system', label: 'Система', color: '#8da8c4' }
];

export function parseTimeSec(timeStr) {
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
}

export function formatSecToClock(totalSec) {
  const clamped = Math.max(0, Math.round(totalSec)) % 86400;
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export default function JournalTimeline({
  rows = [],
  selectedIdx = null,
  onSelect,
  onSelectCluster
}) {
  const [hoveredClusterKey, setHoveredClusterKey] = useState(null);
  const [hoveredLane, setHoveredLane] = useState(null);
  const [cursorX, setCursorX] = useState(null);
  const [zoom, setZoom] = useState(1); // 1 | 2 | 4 | 8
  const [panRatio, setPanRatio] = useState(0); // 0..1

  const parsed = useMemo(() => {
    const items = rows.map((ev, idx) => ({
      ev,
      idx,
      sec: parseTimeSec(ev.time)
    }));
    const validSecs = items.map((x) => x.sec).filter((v) => v !== null);
    if (!validSecs.length) {
      return {
        items,
        minSec: 0,
        maxSec: Math.max(1, rows.length - 1),
        rawMin: 0,
        rawMax: Math.max(1, rows.length - 1),
        hasClock: false
      };
    }
    const rawMin = Math.min(...validSecs);
    const rawMax = Math.max(...validSecs);
    const span = Math.max(12, rawMax - rawMin);
    const margin = Math.max(2, Math.round(span * 0.05));
    return {
      items,
      minSec: rawMin - margin,
      maxSec: rawMax + margin,
      rawMin,
      rawMax,
      hasClock: true
    };
  }, [rows]);

  const totalSpan = Math.max(1, parsed.maxSec - parsed.minSec);
  const viewSpan = totalSpan / zoom;
  const maxOffset = Math.max(0, totalSpan - viewSpan);
  const viewStart = parsed.minSec + maxOffset * panRatio;
  const viewEnd = viewStart + viewSpan;

  // При выборе строки в таблице перемещаем область просмотра, если маркер вне видимого окна
  useEffect(() => {
    if (selectedIdx === null || zoom <= 1 || !parsed.items[selectedIdx]) return;
    const item = parsed.items[selectedIdx];
    const val = parsed.hasClock && item.sec !== null ? item.sec : item.idx;
    if (val < viewStart || val > viewEnd) {
      const targetStart = Math.max(parsed.minSec, Math.min(parsed.maxSec - viewSpan, val - viewSpan / 2));
      const nextRatio = maxOffset > 0 ? (targetStart - parsed.minSec) / maxOffset : 0;
      setPanRatio(Math.max(0, Math.min(1, nextRatio)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIdx]);

  // Корзины плотности событий для обзорной мини-шкалы (строго по фактическим меткам времени)
  const densityBins = useMemo(() => {
    const binCount = 28;
    const counts = Array(binCount).fill(0);
    parsed.items.forEach((item) => {
      const val = parsed.hasClock && item.sec !== null ? item.sec : item.idx;
      const norm = Math.max(0, Math.min(0.9999, (val - parsed.minSec) / totalSpan));
      counts[Math.floor(norm * binCount)] += 1;
    });
    const maxCount = Math.max(1, ...counts);
    return { counts, maxCount, binCount };
  }, [parsed, totalSpan]);

  const laneCounts = useMemo(() => {
    const acc = { alarm: 0, instructor: 0, student: 0, system: 0 };
    rows.forEach((ev) => {
      if (acc[ev.type] !== undefined) acc[ev.type] += 1;
    });
    return acc;
  }, [rows]);

  const plotW = 920;
  const padL = 18;
  const padR = 18;
  const innerW = plotW - padL - padR;
  const laneH = 44;
  const axisH = 30;
  const svgH = LANES.length * laneH + axisH;

  const xForVal = (val) => padL + ((val - viewStart) / Math.max(1, viewEnd - viewStart)) * innerW;

  // Кластеризация перекрывающихся маркеров на каждой дорожке (порог 22px)
  const laneClusters = useMemo(() => {
    const thresholdPx = 22;
    const result = {};
    LANES.forEach((lane) => {
      const visibleItems = parsed.items
        .filter((it) => it.ev.type === lane.id)
        .map((it) => {
          const val = parsed.hasClock && it.sec !== null ? it.sec : it.idx;
          return { ...it, val, x: xForVal(val) };
        })
        .filter((it) => it.x >= padL - 12 && it.x <= plotW - padR + 12)
        .sort((a, b) => a.x - b.x);

      const clusters = [];
      visibleItems.forEach((it) => {
        const last = clusters[clusters.length - 1];
        if (last && Math.abs(it.x - last.x) < thresholdPx) {
          last.items.push(it);
          last.x = last.items.reduce((s, p) => s + p.x, 0) / last.items.length;
        } else {
          clusters.push({
            key: `${lane.id}-${it.idx}`,
            laneId: lane.id,
            color: lane.color,
            x: it.x,
            items: [it]
          });
        }
      });
      result[lane.id] = clusters;
    });
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, viewStart, viewEnd]);

  const hoveredCluster = useMemo(() => {
    if (!hoveredClusterKey) return null;
    for (const lane of LANES) {
      const found = (laneClusters[lane.id] || []).find((c) => c.key === hoveredClusterKey);
      if (found) return { ...found, lane };
    }
    return null;
  }, [hoveredClusterKey, laneClusters]);

  if (!rows.length) {
    return null;
  }

  const tickCount = 6;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const ratio = i / (tickCount - 1);
    const secVal = viewStart + ratio * (viewEnd - viewStart);
    return {
      x: padL + ratio * innerW,
      label: parsed.hasClock ? formatSecToClock(secVal) : `#${Math.round(secVal) + 1}`
    };
  });

  const handleSetZoom = (nextZoom) => {
    setZoom(nextZoom);
    if (nextZoom === 1) setPanRatio(0);
  };

  const handleClusterClick = (cluster) => {
    if (cluster.items.length === 1) {
      const idx = cluster.items[0].idx;
      if (onSelect) onSelect(selectedIdx === idx ? null : idx);
      return;
    }
    const vals = cluster.items.map((it) => it.val);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    if (maxV > minV && zoom < 8) {
      const nextZoom = Math.min(8, zoom * 2);
      const nextViewSpan = totalSpan / nextZoom;
      const center = (minV + maxV) / 2;
      const nextMaxOffset = Math.max(0, totalSpan - nextViewSpan);
      const nextStart = Math.max(parsed.minSec, Math.min(parsed.maxSec - nextViewSpan, center - nextViewSpan / 2));
      setZoom(nextZoom);
      setPanRatio(nextMaxOffset > 0 ? (nextStart - parsed.minSec) / nextMaxOffset : 0);
    }
    if (onSelect) onSelect(cluster.items[0].idx);
    if (onSelectCluster) onSelectCluster(cluster.items.map((it) => it.idx));
  };

  const handleMinimapClick = (e) => {
    if (zoom <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const centerSec = parsed.minSec + clickNorm * totalSpan;
    const targetStart = Math.max(parsed.minSec, Math.min(parsed.maxSec - viewSpan, centerSec - viewSpan / 2));
    setPanRatio(maxOffset > 0 ? (targetStart - parsed.minSec) / maxOffset : 0);
  };

  const handleCanvasMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * plotW;
    if (svgX >= padL && svgX <= plotW - padR) {
      setCursorX(svgX);
    } else {
      setCursorX(null);
    }
  };

  const minimapStartPct = ((viewStart - parsed.minSec) / totalSpan) * 100;
  const minimapWidthPct = (viewSpan / totalSpan) * 100;

  return (
    <div className="trace-explorer">
      {/* Панель управления временной шкалой и масштабом */}
      <div className="trace-toolbar">
        <div className="trace-toolbar-title">
          <h3>Временная шкала и плотность событий</h3>
          <span className="mono">
            {parsed.hasClock
              ? `${formatSecToClock(parsed.rawMin)} — ${formatSecToClock(parsed.rawMax)}`
              : `${rows.length} записей`}
          </span>
        </div>

        <div className="trace-toolbar-controls">
          <div className="segmented" role="group" aria-label="Масштаб временной шкалы">
            {[1, 2, 4, 8].map((z) => (
              <button
                type="button"
                key={z}
                className={`segmented-btn ${zoom === z ? 'selected' : ''}`}
                onClick={() => handleSetZoom(z)}
              >
                {z}×
              </button>
            ))}
          </div>
          {zoom > 1 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleSetZoom(1)}>
              Весь диапазон
            </button>
          )}
        </div>
      </div>

      {/* 6.3. Обзорная шкала плотности событий (Minimap) */}
      <div className="trace-minimap-row">
        <div className="trace-minimap-label">
          <span>Плотность</span>
          <small>Обзор диапазона</small>
        </div>
        <div
          className="trace-minimap-track"
          onClick={handleMinimapClick}
          role="presentation"
          title={zoom > 1 ? 'Нажмите для перехода к участку диапазона' : 'Обзор активности журнала'}
        >
          <div className="trace-density-bars" aria-hidden="true">
            {densityBins.counts.map((cnt, i) => (
              <span
                key={i}
                className={`trace-density-bar ${cnt > 0 ? 'active' : ''}`}
                style={{ height: `${cnt > 0 ? Math.max(18, (cnt / densityBins.maxCount) * 100) : 6}%` }}
              />
            ))}
          </div>
          <div
            className="trace-minimap-window"
            style={{ left: `${minimapStartPct}%`, width: `${Math.min(100, minimapWidthPct)}%` }}
          />
        </div>
      </div>

      {/* 6.2. Основная 4-дорожечная область трассировки */}
      <div className="trace-grid-shell">
        <div className="trace-lanes-rail" aria-label="Дорожки категорий событий">
          {LANES.map((lane) => {
            const isHover = hoveredLane === lane.id;
            return (
              <div
                key={lane.id}
                className={`trace-lane-label ${isHover ? 'active' : ''}`}
                onMouseEnter={() => setHoveredLane(lane.id)}
                onMouseLeave={() => setHoveredLane(null)}
              >
                <span className="trace-lane-accent" style={{ background: lane.color }} />
                <span className="trace-lane-name">{lane.label}</span>
                <span className="trace-lane-count mono">{laneCounts[lane.id]}</span>
              </div>
            );
          })}
          <div className="trace-lane-axis-spacer mono">Время</div>
        </div>

        <div className="trace-canvas-wrap">
          <svg
            className="trace-svg"
            viewBox={`0 0 ${plotW} ${svgH}`}
            role="img"
            aria-label="Интерактивная временная шкала событий учебной сессии по фактическому времени"
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              setCursorX(null);
              setHoveredClusterKey(null);
            }}
          >
            <rect x="0" y="0" width={plotW} height={svgH} fill="var(--bg-chart-plot)" />

            {/* Фоновые полосы дорожек */}
            {LANES.map((lane, i) => {
              const yTop = i * laneH;
              const yMid = yTop + laneH / 2;
              const isHover = hoveredLane === lane.id;
              return (
                <g
                  key={lane.id}
                  onMouseEnter={() => setHoveredLane(lane.id)}
                  onMouseLeave={() => setHoveredLane(null)}
                >
                  <rect
                    x="0"
                    y={yTop}
                    width={plotW}
                    height={laneH}
                    fill={
                      isHover
                        ? 'var(--chart-band)'
                        : i % 2 === 1
                          ? 'var(--trace-stripe-bg)'
                          : 'transparent'
                    }
                  />
                  <line
                    x1="0"
                    y1={yTop + laneH}
                    x2={plotW}
                    y2={yTop + laneH}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                  />
                  <line
                    x1={padL}
                    y1={yMid}
                    x2={plotW - padR}
                    y2={yMid}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                    strokeDasharray="2 4"
                    opacity="0.6"
                  />
                </g>
              );
            })}

            {/* Вертикальная временная сетка и читаемые отметки времени */}
            {ticks.map((t, i) => (
              <g key={i}>
                <line
                  x1={t.x}
                  y1="0"
                  x2={t.x}
                  y2={LANES.length * laneH}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                />
                <text
                  x={t.x}
                  y={svgH - 9}
                  textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
                  fontSize="11.5"
                  fontFamily="var(--font-mono)"
                  fill="var(--chart-axis)"
                >
                  {t.label}
                </text>
              </g>
            ))}

            {/* Вертикальный интерактивный курсор */}
            {cursorX !== null && (
              <line
                x1={cursorX}
                y1="0"
                x2={cursorX}
                y2={LANES.length * laneH}
                stroke="rgba(56, 200, 255, 0.42)"
                strokeWidth="1"
                strokeDasharray="3 3"
                pointerEvents="none"
              />
            )}

            {/* Маркеры и кластеры событий по фактическому времени */}
            {LANES.map((lane, laneIndex) => {
              const cy = laneIndex * laneH + laneH / 2;
              const clusters = laneClusters[lane.id] || [];
              return clusters.map((cluster) => {
                const isSelected = cluster.items.some((it) => it.idx === selectedIdx);
                const isHover = hoveredClusterKey === cluster.key;
                const isMulti = cluster.items.length > 1;
                const cx = cluster.x;

                return (
                  <g
                    key={cluster.key}
                    className="timeline-marker"
                    onClick={() => handleClusterClick(cluster)}
                    onMouseEnter={() => {
                      setHoveredClusterKey(cluster.key);
                      setHoveredLane(lane.id);
                    }}
                    onMouseLeave={() => setHoveredClusterKey(null)}
                  >
                    {(isSelected || isHover) && (
                      <>
                        <line
                          x1={cx}
                          y1="0"
                          x2={cx}
                          y2={LANES.length * laneH}
                          stroke={lane.color}
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                          opacity="0.72"
                        />
                        <circle cx={cx} cy={cy} r={isMulti ? 16 : 13} fill={lane.color} opacity="0.2" />
                      </>
                    )}

                    {isMulti ? (
                      <g>
                        <circle
                          cx={cx}
                          cy={cy}
                          r="11.5"
                          fill="#0b1d35"
                          stroke={lane.color}
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={cy + 4}
                          textAnchor="middle"
                          fontFamily="var(--font-mono)"
                          fontSize="11"
                          fontWeight="700"
                          fill="#f0f7ff"
                        >
                          {cluster.items.length}
                        </text>
                      </g>
                    ) : lane.id === 'alarm' ? (
                      <polygon
                        points={`${cx},${cy - 8} ${cx + 8},${cy + 6.5} ${cx - 8},${cy + 6.5}`}
                        fill={lane.color}
                        stroke={isSelected ? '#ffffff' : '#081324'}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    ) : lane.id === 'instructor' ? (
                      <polygon
                        points={`${cx},${cy - 7.5} ${cx + 7.5},${cy} ${cx},${cy + 7.5} ${cx - 7.5},${cy}`}
                        fill={lane.color}
                        stroke={isSelected ? '#ffffff' : '#081324'}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    ) : lane.id === 'system' ? (
                      <rect
                        x={cx - 6}
                        y={cy - 6}
                        width="12"
                        height="12"
                        rx="2"
                        fill={lane.color}
                        stroke={isSelected ? '#ffffff' : '#081324'}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    ) : (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected || isHover ? 7.5 : 6.2}
                        fill={lane.color}
                        stroke={isSelected ? '#ffffff' : '#081324'}
                        strokeWidth={isSelected ? 2 : 1.4}
                      />
                    )}
                  </g>
                );
              });
            })}

            {/* Контекстная всплывающая подсказка при наведении */}
            {hoveredCluster && (
              <g
                pointerEvents="none"
                transform={`translate(${Math.min(plotW - 296, Math.max(padL + 6, hoveredCluster.x + 14))}, ${Math.max(8, Math.min(LANES.length * laneH - 58, LANES.findIndex((l) => l.id === hoveredCluster.laneId) * laneH + 2))})`}
              >
                <rect
                  width="284"
                  height="52"
                  rx="7"
                  fill="var(--bg-chart-tooltip)"
                  stroke={hoveredCluster.color}
                  strokeWidth="1.2"
                />
                <text
                  x="12"
                  y="20"
                  fontFamily="var(--font-mono)"
                  fontSize="11"
                  fontWeight="600"
                  fill={hoveredCluster.color}
                >
                  {hoveredCluster.items.length > 1
                    ? `Кластер (${hoveredCluster.items.length} событий) · ${hoveredCluster.items[0].ev.time}`
                    : `${hoveredCluster.items[0].ev.time} · ${typeLabel(hoveredCluster.laneId)}`}
                </text>
                <text x="12" y="38" fontFamily="var(--font-sans)" fontSize="12" fill="var(--chart-text-primary)">
                  {hoveredCluster.items.length > 1
                    ? 'Нажмите, чтобы приблизить или просмотреть записи'
                    : hoveredCluster.items[0].ev.text.length > 36
                      ? `${hoveredCluster.items[0].ev.text.slice(0, 36)}…`
                      : hoveredCluster.items[0].ev.text}
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Горизонтальное перемещение при масштабировании */}
      {zoom > 1 && (
        <div className="explorer-pan-bar">
          <span className="mono">{formatSecToClock(viewStart)}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={panRatio}
            aria-label="Горизонтальное перемещение по временной шкале"
            className="vver-range-slider"
            onChange={(e) => setPanRatio(Number(e.target.value))}
          />
          <span className="mono">{formatSecToClock(viewEnd)}</span>
        </div>
      )}
    </div>
  );
}
