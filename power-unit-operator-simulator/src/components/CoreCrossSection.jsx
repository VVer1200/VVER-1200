// Назначение файла: Интерактивная 3D-проекция реактора ВВЭР-1200 + голографическая гексагональная картограмма 61 ТВС активной зоны.
import React, { useMemo, useState } from 'react';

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
      const cy = HEX_RADIUS * ((SQRT3 / 2) * q + SQRT3 * r) * 1.02;
      const hasSuz =
        ring === 0 ||
        (ring === 2 && (q === 0 || r === 0 || s === 0)) ||
        (ring === 3 && Math.abs(q) === 3 && r === 0) ||
        (ring === 3 && Math.abs(r) === 3 && q === 0) ||
        (ring === 3 && Math.abs(s) === 3 && q === 0);
      const radialFactor = Math.max(0.68, 1.18 - ring * 0.11 + ((q * 7 + r * 13) % 5) * 0.015);
      cells.push({
        id: `ТВС-${String(idx).padStart(2, '0')}`,
        q,
        r,
        ring,
        cx,
        cy,
        hasSuz,
        suzGroup: hasSuz ? (ring === 0 ? 10 : (Math.abs(q * 3 + r * 5) % 9) + 1) : null,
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
  const [selectedId, setSelectedId] = useState('ТВС-31');

  const power = Number(telemetry.power ?? 100);
  const tOut = Number(telemetry.outletTemp ?? 328.9);
  const tIn = Number(telemetry.inletTemp ?? 298.2);
  const p1 = Number(telemetry.primaryPressure ?? 16.2);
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
      return cell.hasSuz ? 'rgba(240, 75, 90, 0.52)' : 'rgba(240, 75, 90, 0.16)';
    }
    if (mapMode === 'suz') {
      return cell.hasSuz ? 'rgba(56, 200, 255, 0.42)' : 'rgba(20, 45, 70, 0.55)';
    }
    if (mapMode === 'flux') {
      const alpha = Math.max(0.16, Math.min(0.84, (cell.localPower / 130) * 0.78));
      return `rgba(73, 223, 223, ${alpha.toFixed(2)})`;
    }
    // Сине-лазурная тепловая шкала с семантическими порогами предупреждения/аварии
    if (cell.localTemp >= 332) return 'rgba(240, 75, 90, 0.55)';
    if (cell.localTemp >= 324) return 'rgba(234, 179, 8, 0.38)';
    if (cell.localTemp >= 314) return 'rgba(56, 200, 255, 0.36)';
    return 'rgba(37, 139, 255, 0.26)';
  };

  return (
    <div className="core-twin-wrap">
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
        <span className="mono core-meta-tag">
          61 ТВС · ОР СУЗ {scram ? 'СБРОС' : `${rodPct.toFixed(0)}%`} · ΔT {(tOut - tIn).toFixed(1)} °C
        </span>
      </div>

      {/* Интегрированный 3-колоночный блок: 3D-разрез реактора + 61-ТВС гексагональная картограмма + инспектор ТВС */}
      <div className="core-twin-grid">
        {/* Объёмный разрез корпуса реактора ВВЭР-1200 без наложенных плашек */}
        <div className="core-3d-cutaway">
          <img
            src="/assets/twin/reactor-core-3d.jpg"
            alt="Объёмный разрез корпуса реактора ВВЭР-1200"
            className="core-3d-img"
          />
          <div className="core-3d-caption mono">
            <span>СУЗ {scram ? 'АЗ-1' : `${rodPct.toFixed(0)}%`}</span>
            <span>{tOut.toFixed(1)} °C</span>
            <span>{p1.toFixed(2)} МПа</span>
          </div>
        </div>

        {/* Гексагональная картограмма 61 ТВС */}
        <div className="core-svg-frame">
          <svg
            className="core-svg"
            viewBox="-138 -126 276 252"
            role="img"
            aria-label="Гексагональная картограмма 61 ТВС активной зоны реактора ВВЭР-1200"
          >
            <defs>
              <radialGradient id="coreBgGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#142d46" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#050d1b" stopOpacity="1" />
              </radialGradient>
            </defs>
            <circle
              cx="0"
              cy="0"
              r="118"
              fill="url(#coreBgGlow)"
              stroke="#27517a"
              strokeWidth="2"
            />
            <circle
              cx="0"
              cy="0"
              r="110"
              fill="none"
              stroke="rgba(56, 200, 255, 0.28)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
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
                  r="11.5"
                  fill="#0a1729"
                  stroke={loop.on ? '#22c58b' : '#f04b5a'}
                  strokeWidth="1.5"
                />
                <text
                  x={loop.x}
                  y={loop.y + 0.5}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize="8.5"
                  fontWeight="600"
                  fill={loop.on ? '#e5f2ff' : '#f04b5a'}
                >
                  {loop.label}
                </text>
              </g>
            ))}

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
                    stroke={isSelected ? '#49dfdf' : 'rgba(56, 200, 255, 0.34)'}
                    strokeWidth={isSelected ? 2 : 0.85}
                  />
                  {cell.hasSuz && (
                    <circle
                      cx={cell.cx}
                      cy={cell.cy}
                      r={mapMode === 'suz' ? 4.3 : 2.6}
                      fill={scram ? '#f04b5a' : '#49dfdf'}
                      stroke="#050d1b"
                      strokeWidth="0.9"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Инспектор выбранной ТВС */}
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
              <span>Коэф. Kq</span>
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
            <span><i style={{ background: '#258bff' }} /> &lt; 314 °C</span>
            <span><i style={{ background: '#38c8ff' }} /> 314–324 °C</span>
            <span><i style={{ background: '#eab308' }} /> 324–332 °C</span>
            <span><i style={{ background: '#f04b5a' }} /> &gt; 332 °C</span>
            <span><i style={{ background: '#49dfdf', borderRadius: '50%' }} /> ОР СУЗ</span>
          </div>
        </div>
      </div>
    </div>
  );
}
