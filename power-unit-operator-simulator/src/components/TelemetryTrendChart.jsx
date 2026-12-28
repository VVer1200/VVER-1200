// Назначение файла: График временного ряда телеметрии ВВЭР-1200 в едином коммерческом стиле с курсором, ползунком отсчёта и сводкой Мин/Макс/Среднее.
import React, { useMemo, useState } from 'react';

const CHANNELS = [
  {
    key: 'power',
    label: 'Мощность',
    fullTitle: 'Мощность реактора',
    unit: '% Nном',
    min: 0,
    max: 115,
    nomLow: 95,
    nomHigh: 105,
    nominal: 100,
    decimals: 1
  },
  {
    key: 'primaryPressure',
    label: 'Давление I к.',
    fullTitle: 'Давление первого контура',
    unit: 'МПа',
    min: 14.0,
    max: 18.0,
    nomLow: 15.5,
    nomHigh: 16.6,
    nominal: 16.2,
    decimals: 2
  },
  {
    key: 'outletTemp',
    label: 'T выхода АЗ',
    fullTitle: 'Температура на выходе АЗ',
    unit: '°C',
    min: 280,
    max: 345,
    nomLow: 315,
    nomHigh: 332,
    nominal: 328.9,
    decimals: 1
  },
  {
    key: 'sgLevel',
    label: 'Уровень ПГ',
    fullTitle: 'Уровень воды в парогенераторе',
    unit: 'м',
    min: 1.6,
    max: 3.0,
    nomLow: 2.2,
    nomHigh: 2.6,
    nominal: 2.4,
    decimals: 2
  }
];

const WINDOWS = [
  { id: 30, label: '30 отсч.' },
  { id: 60, label: '60 отсч.' },
  { id: 120, label: '120 отсч.' }
];

function formatOffsetLabel(idx, total) {
  const fromEnd = Math.max(0, total - 1 - idx);
  if (fromEnd === 0) return 'сейчас';
  return `-${fromEnd}`;
}

export default function TelemetryTrendChart({
  history = [],
  isOnline = false,
  selectedChannel,
  onSelectChannel
}) {
  const [internalKey, setInternalKey] = useState('power');
  const [windowSize, setWindowSize] = useState(60);
  const [inspectedIdx, setInspectedIdx] = useState(null);

  const channelKey =
    selectedChannel && CHANNELS.some((c) => c.key === selectedChannel)
      ? selectedChannel
      : internalKey;

  const setChannelKey = (key) => {
    setInternalKey(key);
    setInspectedIdx(null);
    if (typeof onSelectChannel === 'function') onSelectChannel(key);
  };

  const channel = CHANNELS.find((c) => c.key === channelKey) || CHANNELS[0];

  const series = useMemo(() => {
    const sliced = history.slice(-windowSize);
    return sliced.map((pt) => Number(pt[channel.key]) || 0);
  }, [history, windowSize, channel.key]);

  const activeIdx =
    inspectedIdx !== null && inspectedIdx < series.length
      ? inspectedIdx
      : Math.max(0, series.length - 1);

  const currentVal = series.length ? series[series.length - 1] : 0;
  const inspectedVal = series.length ? series[activeIdx] : 0;
  const minVal = series.length ? Math.min(...series) : 0;
  const maxVal = series.length ? Math.max(...series) : 0;
  const avgVal = series.length
    ? series.reduce((acc, v) => acc + v, 0) / series.length
    : 0;

  // Динамически подбираем шкалу Y с сохранением допустимого диапазона и всех экстремумов (без сглаживания)
  const yMin = Math.min(channel.nomLow - (channel.nomHigh - channel.nomLow) * 0.6, minVal);
  const yMax = Math.max(channel.nomHigh + (channel.nomHigh - channel.nomLow) * 0.6, maxVal);
  const domainMin = Math.max(channel.min, Math.floor(yMin * 10) / 10);
  const domainMax = Math.min(channel.max, Math.ceil(yMax * 10) / 10);
  const safeSpan = Math.max(0.2, domainMax - domainMin);

  const width = 720;
  const height = 228;
  const padL = 50;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMap = (val) => {
    const clamped = Math.max(domainMin, Math.min(domainMax, val));
    const ratio = (clamped - domainMin) / safeSpan;
    return padT + plotH * (1 - ratio);
  };

  const xMap = (idx) => {
    if (series.length <= 1) return padL + plotW;
    return padL + (idx / (series.length - 1)) * plotW;
  };

  const pointsAttr = useMemo(() => {
    if (series.length === 0) return '';
    if (series.length === 1) {
      const y = yMap(series[0]).toFixed(1);
      return `${padL},${y} ${padL + plotW},${y}`;
    }
    return series
      .map((val, i) => `${xMap(i).toFixed(1)},${yMap(val).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, domainMin, domainMax]);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = domainMin + safeSpan * t;
    return { val, y: yMap(val) };
  });

  const xTickIndices = useMemo(() => {
    if (series.length <= 1) return [0];
    const steps = Math.min(5, series.length - 1);
    return Array.from({ length: steps + 1 }, (_, i) =>
      Math.round((i / steps) * (series.length - 1))
    );
  }, [series.length]);

  const bandY1 = yMap(channel.nomHigh);
  const bandY2 = yMap(channel.nomLow);
  const nomY = yMap(channel.nominal);

  const activeX = series.length ? xMap(activeIdx) : padL;
  const activeY = series.length ? yMap(inspectedVal) : padT + plotH / 2;

  const handleMouseMove = (e) => {
    if (series.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (relX - padL) / plotW));
    setInspectedIdx(Math.round(ratio * (series.length - 1)));
  };

  const tooltipX = Math.min(width - 156, Math.max(padL + 10, activeX + 14));
  const tooltipY = Math.max(padT + 8, Math.min(padT + plotH - 56, activeY - 48));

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
              onClick={() => {
                setWindowSize(w.id);
                setInspectedIdx(null);
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Единая карточка графика по эталону */}
      <div className="vver-chart-card">
        <div className="vver-chart-header">
          <div className="vver-chart-title-block">
            <span className="vver-chart-label">{channel.fullTitle}</span>
            <div className="vver-chart-hero">
              <strong className="mono">{currentVal.toFixed(channel.decimals)}</strong>
              <span>{channel.unit}</span>
            </div>
          </div>

          <div className="vver-chart-meta">
            <span className={`vver-chart-source ${isOnline ? '' : 'offline'}`}>
              {isOnline ? 'Телеметрия 20 Гц' : 'Демонстрация (опорный буфер)'}
            </span>
            <span className="vver-chart-range">
              Диапазон {channel.nomLow}–{channel.nomHigh} {channel.unit}
            </span>
          </div>
        </div>

        <div className="vver-chart-svg-frame">
          <svg
            className="trend-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`Временной ряд: ${channel.fullTitle}, текущее значение ${currentVal.toFixed(channel.decimals)} ${channel.unit}`}
            onMouseMove={handleMouseMove}
          >
            <defs>
              <linearGradient id="trendAreaRef" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-line-primary)" stopOpacity="0.24" />
                <stop offset="100%" stopColor="var(--chart-line-primary)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            <rect x="0" y="0" width={width} height={height} fill="var(--bg-chart-plot)" />

            {/* Область допустимых значений */}
            <rect
              x={padL}
              y={bandY1}
              width={plotW}
              height={Math.max(1, bandY2 - bandY1)}
              fill="var(--chart-band)"
            />

            {/* Горизонтальная сетка и ось Y */}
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
                  x={padL - 10}
                  y={tick.y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--chart-axis)"
                >
                  {tick.val.toFixed(channel.decimals === 2 ? 2 : 0)}
                </text>
              </g>
            ))}

            {/* Вертикальная сетка и ось X */}
            {xTickIndices.map((idx, i) => {
              const x = xMap(idx);
              return (
                <g key={`${idx}-${i}`}>
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={padT + plotH}
                    stroke="var(--chart-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y={height - 8}
                    textAnchor={i === 0 ? 'start' : i === xTickIndices.length - 1 ? 'end' : 'middle'}
                    fontSize="11"
                    fontFamily="var(--font-mono)"
                    fill="var(--chart-axis)"
                  >
                    {formatOffsetLabel(idx, series.length)}
                  </text>
                </g>
              );
            })}

            {/* Пунктирная линия номинала */}
            <line
              x1={padL}
              y1={nomY}
              x2={padL + plotW}
              y2={nomY}
              stroke="var(--chart-nom-line)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {/* Несглаженная кривая и градиентная заливка */}
            {pointsAttr && (
              <>
                <polygon
                  fill="url(#trendAreaRef)"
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

            {/* Вертикальный курсор, маркер выбранного отсчёта и всплывающая карточка */}
            {series.length > 0 && (
              <g pointerEvents="none">
                <line
                  x1={activeX}
                  y1={padT}
                  x2={activeX}
                  y2={padT + plotH}
                  stroke="var(--chart-cursor)"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={activeX}
                  cy={activeY}
                  r="5.5"
                  fill="var(--chart-line-primary)"
                  stroke="var(--bg-chart-tooltip)"
                  strokeWidth="2"
                />
                <g transform={`translate(${tooltipX}, ${tooltipY})`}>
                  <rect
                    width="142"
                    height="46"
                    rx="7"
                    fill="var(--bg-chart-tooltip)"
                    stroke="var(--accent)"
                    strokeWidth="1.2"
                  />
                  <text x="12" y="18" fontFamily="var(--font-sans)" fontSize="11" fill="var(--chart-text-secondary)">
                    Отсчёт #{activeIdx + 1}
                  </text>
                  <text
                    x="12"
                    y="36"
                    fontFamily="var(--font-mono)"
                    fontSize="14"
                    fontWeight="700"
                    fill="var(--chart-text-primary)"
                  >
                    {inspectedVal.toFixed(channel.decimals)} {channel.unit}
                  </text>
                </g>
              </g>
            )}
          </svg>
        </div>

        {/* Ползунок выбора отсчёта по оси времени */}
        {series.length > 1 && (
          <div className="vver-chart-scrubber">
            <input
              type="range"
              min="0"
              max={series.length - 1}
              step="1"
              value={activeIdx}
              aria-label="Выбор отсчёта на графике телеметрии"
              className="vver-range-slider"
              onChange={(e) => setInspectedIdx(Number(e.target.value))}
            />
          </div>
        )}

        {/* Сводная нижняя строка статистики */}
        <div className="vver-chart-footer">
          <div className="vver-chart-stat">
            <span>Минимум</span>
            <strong className="mono">
              {minVal.toFixed(channel.decimals)} {channel.unit}
            </strong>
          </div>
          <div className="vver-chart-stat">
            <span>Максимум</span>
            <strong className="mono">
              {maxVal.toFixed(channel.decimals)} {channel.unit}
            </strong>
          </div>
          <div className="vver-chart-stat">
            <span>Среднее</span>
            <strong className="mono">
              {avgVal.toFixed(channel.decimals)} {channel.unit}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
