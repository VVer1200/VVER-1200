// Назначение файла: Интерактивная гексагональная картограмма 61 ТВС активной зоны ВВЭР-1200 (эксклюзивно для Мониторинга).
import React, { useMemo, useState } from 'react';

// Генерация 61 гексагональной сборки (радиус 4 кольца: 1 + 6 + 12 + 18 + 24 = 61)
const HEX_RADIUS = 13.5;
const SQRT3 = Math.sqrt(3);

function buildCoreCells() {
  const cells = [];
  let idx = 1;
  for (let q = -4; q <= 4; q += 1) {
    const r1 = Math.max(-4, -q - 4);
    const r2 = Math.min(4, -q + 4);
    for (let r = r1; r <= r2; r += 1) {
      const s = -q - r;
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      const cx = HEX_RADIUS * 1.52 * q;
      const cy = HEX_RADIUS * (SQRT3 / 2 * q + SQRT3 * r) * 1.02;
      // Кластеры ОР СУЗ: центр + симметричные позиции на кольцах 2 и 3
      const hasSuz =
        ring === 0 ||
        (ring === 2 && (q === 0 || r === 0 || s === 0)) ||
        (ring === 3 && Math.abs(q) === 3 && r === 0) ||
        (ring === 3 && Math.abs(r) === 3 && q === 0) ||
        (ring === 3 && Math.abs(s) === 3 && q === 0);
      // Детерминированный радиальный профиль энерговыделения Kq
      const radialFactor = Math.max(0.68, 1.18 - ring * 0.11 + ((q * 7 + r * 13) % 5) * 0.015);
      cells.push({
        id: `ТВС-${String(idx).padStart(2, '0')}`,
        q,
        r,
        ring,
        cx,
        cy,
        hasSuz,
        suzGroup: hasSuz ? ((ring === 0 ? 10 : ((Math.abs(q * 3 + r * 5) % 9) + 1))) : null,
        radialFactor
      });
      idx += 1;
    }
  }
  return cells;
}

const CORE_CELLS = buildCoreCells();

function hexPoints(cx, cy, radius) {
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export default function CoreCrossSection({ telemetry = {} }) {
  const [mapMode, setMapMode] = useState('thermal'); // 'thermal' | 'suz' | 'flux'
  const [selectedId, setSelectedId] = useState('ТВС-31'); // центральная сборка

  const power = Number(telemetry.power ?? 100);
  const tOut = Number(telemetry.outletTemp ?? 328.9);
  const tIn = Number(telemetry.inletTemp ?? 298.2);
  const scram = Boolean(telemetry.scramActive);
  const rodPct = scram ? 0 : Number(telemetry.rodPosActual ?? 82);
  const activeRcp = Array.isArray(telemetry.rcpStates)
    ? telemetry.rcpStates.filter(Boolean).length
    : telemetry.rcpCountActive ?? 4;

  const enriched = useMemo(
    () =>
      CORE_CELLS.map((cell) => {
        const loopTilt = activeRcp < 4 && cell.q > 0 ? 1.04 : 1.0;
        const kq = Number((cell.radialFactor * loopTilt).toFixed(2));
        const localPower = scram ? 2.1 : Number((power * kq).toFixed(1));
        const localTemp = Number((tIn + (tOut - tIn) * kq * (scram ? 0.25 : 1)).toFixed(1));
        return { ...cell, kq, localPower, localTemp };
      }),
    [power, tOut, tIn, scram, activeRcp]
  );

  const selectedCell = enriched.find((c) => c.id === selectedId) || enriched[30];

  const getCellFill = (cell) => {
    if (scram) {
      return cell.hasSuz ? 'rgba(240, 82, 82, 0.42)' : 'rgba(240, 82, 82, 0.12)';
    }
    if (mapMode === 'suz') {
      if (cell.hasSuz) return 'rgba(88, 166, 255, 0.34)';
      return 'var(--bg-surface-2)';
    }
    if (mapMode === 'flux') {
      const alpha = Math.max(0.14, Math.min(0.75, (cell.localPower / 130) * 0.72));
      return `rgba(88, 166, 255, ${alpha.toFixed(2)})`;
    }
    // thermal
    if (cell.localTemp >= 332) return 'rgba(240, 82, 82, 0.46)';
    if (cell.localTemp >= 324) return 'rgba(232, 155, 60, 0.44)';
    if (cell.localTemp >= 314) return 'rgba(232, 155, 60, 0.24)';
    return 'rgba(52, 199, 123, 0.2)';
  };

  return (
    <div className="core-map-wrap">
      <div className="core-map-toolbar">
        <div className="segmented" role="tablist" aria-label="Режим картограммы активной зоны">
          {[
            ['thermal', 'Тепловое поле'],
            ['suz', 'Кластеры СУЗ'],
            ['flux', 'Поток нейтронов']
          ].map(([id, label]) => (
            <button
              type="button"
              role="tab"
              aria-selected={mapMode === id}
              key={id}
              className={`segmented-btn ${mapMode === id ? 'selected' : ''}`}
              onClick={() => setMapMode(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          61 ТВС · ОР СУЗ {scram ? 'СБРОС' : `${rodPct.toFixed(0)}%`}
        </span>
      </div>

      <div className="core-map-body">
        <div className="core-svg-frame">
          <svg
            className="core-svg"
            viewBox="-138 -126 276 252"
            role="img"
            aria-label="Гексагональная картограмма 61 ТВС активной зоны реактора ВВЭР-1200"
          >
            {/* Корпус и выгородка реактора */}
            <circle
              cx="0"
              cy="0"
              r="118"
              fill="var(--bg-app)"
              stroke="var(--border-default)"
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="0"
              r="110"
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            {/* Метки 4 петель I контура по периметру корпуса */}
            {[
              { label: 'П1', x: -106, y: -62, on: telemetry.rcpStates?.[0] !== false },
              { label: 'П2', x: 106, y: -62, on: telemetry.rcpStates?.[1] !== false },
              { label: 'П3', x: 106, y: 68, on: telemetry.rcpStates?.[2] !== false },
              { label: 'П4', x: -106, y: 68, on: telemetry.rcpStates?.[3] !== false }
            ].map((loop) => (
              <g key={loop.label}>
                <circle
                  cx={loop.x}
                  cy={loop.y - 3}
                  r="11"
                  fill="var(--bg-surface-2)"
                  stroke={loop.on ? 'var(--status-ok)' : 'var(--status-danger)'}
                  strokeWidth="1.4"
                />
                <text
                  x={loop.x}
                  y={loop.y + 0.5}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize="8"
                  fontWeight="600"
                  fill={loop.on ? 'var(--text-primary)' : 'var(--status-danger)'}
                >
                  {loop.label}
                </text>
              </g>
            ))}

            {/* 61 гексагональная ТВС */}
            {enriched.map((cell) => {
              const isSelected = cell.id === selectedCell.id;
              return (
                <g
                  key={cell.id}
                  className="core-hex-cell"
                  onClick={() => setSelectedId(cell.id)}
                  onMouseEnter={() => setSelectedId(cell.id)}
                >
                  <polygon
                    points={hexPoints(cell.cx, cell.cy, HEX_RADIUS - 1.1)}
                    fill={getCellFill(cell)}
                    stroke={isSelected ? 'var(--text-primary)' : 'var(--border-default)'}
                    strokeWidth={isSelected ? 1.8 : 0.8}
                  />
                  {cell.hasSuz && (
                    <circle
                      cx={cell.cx}
                      cy={cell.cy}
                      r={mapMode === 'suz' ? 4.2 : 2.6}
                      fill={scram ? 'var(--status-danger)' : 'var(--accent)'}
                      stroke="var(--bg-app)"
                      strokeWidth="0.9"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="core-inspector">
          <div className="core-inspector-head">
            <span className="mono core-cell-id">{selectedCell.id}</span>
            <span className="core-cell-ring">Кольцо {selectedCell.ring}</span>
          </div>

          <div className="core-inspector-grid">
            <div className="core-metric">
              <span>Температура выхода</span>
              <b className="mono">{selectedCell.localTemp} °C</b>
            </div>
            <div className="core-metric">
              <span>Коэф. неравномерности Kq</span>
              <b className="mono">{selectedCell.kq}</b>
            </div>
            <div className="core-metric">
              <span>Локальная мощность</span>
              <b className="mono">{selectedCell.localPower} %</b>
            </div>
            <div className="core-metric">
              <span>Кластер ОР СУЗ</span>
              <b className="mono">
                {selectedCell.hasSuz
                  ? scram
                    ? `Гр. ${selectedCell.suzGroup} · СБРОС`
                    : `Гр. ${selectedCell.suzGroup} · ${rodPct.toFixed(0)}%`
                  : 'Без кластера'}
              </b>
            </div>
          </div>

          <div className="core-legend-bar">
            <span><i style={{ background: 'var(--status-ok)' }} /> &lt; 314 °C</span>
            <span><i style={{ background: 'var(--reactor-amber)' }} /> 314–332 °C</span>
            <span><i style={{ background: 'var(--status-danger)' }} /> &gt; 332 °C</span>
            <span><i style={{ background: 'var(--accent)', borderRadius: '50%' }} /> ОР СУЗ</span>
          </div>
        </div>
      </div>
    </div>
  );
}
