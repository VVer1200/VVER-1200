// Назначение файла: Информативный график временного ряда телеметрии ВВЭР-1200 с осями, единицами и номинальным диапазоном.
import React, { useMemo, useState } from 'react';

const CHANNELS = [
  {
    key: 'power',
    label: 'Мощность',
    unit: '% Nном',
    min: 0,
    max: 115,
    nomLow: 95,
    nomHigh: 105,
    decimals: 1
  },
  {
    key: 'primaryPressure',
    label: 'Давление I к.',
    unit: 'МПа',
    min: 14.0,
    max: 18.0,
    nomLow: 15.5,
    nomHigh: 16.6,
    decimals: 2
  },
  {
    key: 'outletTemp',
    label: 'T выхода АЗ',
    unit: '°C',
    min: 280,
    max: 345,
    nomLow: 315,
    nomHigh: 332,
    decimals: 1
  },
  {
    key: 'sgLevel',
    label: 'Уровень ПГ',
    unit: 'м',
    min: 1.5,
    max: 3.0,
    nomLow: 2.2,
    nomHigh: 2.6,
    decimals: 2
  }
];

const WINDOWS = [
  { id: 30, label: '30 отсч.' },
  { id: 60, label: '60 отсч.' },
  { id: 120, label: '120 отсч.' }
];

export default function TelemetryTrendChart({ history = [], isOnline = false }) {
  const [channelKey, setChannelKey] = useState('power');
  const [windowSize, setWindowSize] = useState(60);
  const [hoverIdx, setHoverIdx] = useState(null);

  const channel = CHANNELS.find((c) => c.key === channelKey) || CHANNELS[0];

  const series = useMemo(() => {
    const sliced = history.slice(-windowSize);
    return sliced.map((pt) => Number(pt[channel.key]) || 0);
  }, [history, windowSize, channel.key]);

  const width = 640;
  const height = 196;
  const padL = 46;
  const padR = 14;
  const padT = 12;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMap = (val) => {
    const clamped = Math.max(channel.min, Math.min(channel.max, val));
    const ratio = (clamped - channel.min) / (channel.max - channel.min);
    return padT + plotH * (1 - ratio);
  };

  const pointsAttr = useMemo(() => {
    if (series.length === 0) return '';
    if (series.length === 1) {
      const y = yMap(series[0]).toFixed(1);
      return `${padL},${y} ${padL + plotW},${y}`;
    }
    return series
      .map((val, i) => {
        const x = padL + (i / (series.length - 1)) * plotW;
        const y = yMap(val);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, channel.key]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = channel.min + (channel.max - channel.min) * t;
    return { val, y: yMap(val) };
  });

  const currentVal = series.length ? series[series.length - 1] : 0;
  const inspectedVal =
    hoverIdx !== null && series[hoverIdx] !== undefined ? series[hoverIdx] : currentVal;
  const minVal = series.length ? Math.min(...series) : 0;
  const maxVal = series.length ? Math.max(...series) : 0;

  const bandY1 = yMap(channel.nomHigh);
  const bandY2 = yMap(channel.nomLow);

  const handleMouseMove = (e) => {
    if (series.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    setHoverIdx(Math.round(ratio * (series.length - 1)));
  };

  const hoverX =
    hoverIdx !== null && series.length > 1
      ? padL + (hoverIdx / (series.length - 1)) * plotW
      : null;
  const hoverY = hoverIdx !== null && series[hoverIdx] !== undefined ? yMap(series[hoverIdx]) : null;

  return (
    <div className="trend-chart-wrap">
      <div className="trend-toolbar">
        <div className="segmented" role="tablist" aria-label="Выбор параметра графика">
          {CHANNELS.map((ch) => (
            <button
              type="button"
              role="tab"
              aria-selected={channelKey === ch.key}
              key={ch.key}
              className={`segmented-btn ${channelKey === ch.key ? 'selected' : ''}`}
              onClick={() => setChannelKey(ch.key)}
            >
              {ch.label}
            </button>
          ))}
        </div>

        <div className="segmented" aria-label="Глубина окна">
          {WINDOWS.map((w) => (
            <button
              type="button"
              key={w.id}
              className={`segmented-btn ${windowSize === w.id ? 'selected' : ''}`}
              onClick={() => setWindowSize(w.id)}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      <div className="trend-readout-row">
        <div className="trend-current">
          <strong>{inspectedVal.toFixed(channel.decimals)}</strong>
          <span>
            {channel.unit}
            {hoverIdx !== null ? ` · отсчёт #${hoverIdx + 1}` : ''}
          </span>
        </div>
        <div className="trend-stats">
          <span>Мин: {minVal.toFixed(channel.decimals)}</span>
          <span>Макс: {maxVal.toFixed(channel.decimals)}</span>
          <span>
            Норма: {channel.nomLow}–{channel.nomHigh} {channel.unit}
          </span>
        </div>
      </div>

      <div className="trend-svg-box">
        <svg
          className="trend-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Временной ряд: ${channel.label}, текущее значение ${currentVal.toFixed(channel.decimals)} ${channel.unit}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="trend-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-line-primary)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--chart-line-primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width={width} height={height} fill="var(--bg-blueprint)" />
          {/* Номинальный диапазон */}
          <rect
            x={padL}
            y={bandY1}
            width={plotW}
            height={Math.max(1, bandY2 - bandY1)}
            fill="var(--chart-band)"
          />

          {/* Горизонтальная сетка и подписи оси Y */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padL}
                y1={tick.y}
                x2={padL + plotW}
                y2={tick.y}
                stroke="var(--chart-grid)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                fontSize="10"
                fontFamily="var(--font-mono)"
                fill="var(--chart-axis)"
              >
                {tick.val.toFixed(channel.decimals === 2 ? 1 : 0)}
              </text>
            </g>
          ))}

          {/* Заливка под кривой и линия тренда */}
          {pointsAttr && (
            <>
              <polygon
                fill="url(#trend-area-fill)"
                points={`${padL},${padT + plotH} ${pointsAttr} ${padL + plotW},${padT + plotH}`}
              />
              <polyline
                fill="none"
                stroke="var(--chart-line-primary)"
                strokeWidth="2.2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={pointsAttr}
              />
            </>
          )}

          {/* Интерактивный курсор наведения + плавающая подсказка */}
          {hoverX !== null && hoverY !== null && (
            <g pointerEvents="none">
              <line
                x1={hoverX}
                y1={padT}
                x2={hoverX}
                y2={padT + plotH}
                stroke="var(--accent)"
                strokeWidth="1.2"
                strokeDasharray="3 3"
                opacity="0.85"
              />
              <circle cx={hoverX} cy={hoverY} r="7" fill="var(--accent)" opacity="0.22" />
              <circle
                cx={hoverX}
                cy={hoverY}
                r="3.8"
                fill="var(--accent)"
                stroke="var(--bg-blueprint)"
                strokeWidth="1.5"
              />
              <g transform={`translate(${Math.min(width - 118, Math.max(padL + 4, hoverX + 10))}, ${Math.max(padT + 4, hoverY - 26)})`}>
                <rect width="106" height="22" rx="3" fill="var(--bg-surface-2)" stroke="var(--rule-default)" strokeWidth="1" />
                <text x="53" y="14.5" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fontWeight="600" fill="var(--text-primary)">
                  {inspectedVal.toFixed(channel.decimals)} {channel.unit}
                </text>
              </g>
            </g>
          )}

          {/* Подписи оси X */}
          <text
            x={padL}
            y={height - 6}
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--chart-axis)"
          >
            -{series.length} отсч.
          </text>
          <text
            x={padL + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize="10"
            fontFamily="var(--font-sans)"
            fill="var(--chart-axis)"
          >
            {isOnline ? 'Поток WebSocket (20 Гц, шаг UI 70 мс)' : 'Опорный буфер (ожидание подключения сервера)'}
          </text>
          <text
            x={padL + plotW}
            y={height - 6}
            textAnchor="end"
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--chart-axis)"
          >
            сейчас
          </text>
        </svg>
      </div>
    </div>
  );
}
