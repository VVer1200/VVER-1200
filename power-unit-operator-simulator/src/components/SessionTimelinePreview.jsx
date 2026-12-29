// Назначение файла: Профессиональный график планового профиля учебной сессии (единый стиль графиков, явное отличие от телеметрии).
import React, { useState } from 'react';

const DIFFICULTY_FACTOR = {
  Начальная: { depth: 12, windowMin: 8, label: 'Щадящая динамика' },
  Средняя: { depth: 24, windowMin: 5, label: 'Штатная динамика' },
  Сложная: { depth: 38, windowMin: 3, label: 'Интенсивное возмущение' },
  Экспертная: { depth: 52, windowMin: 2, label: 'Каскадный переходный режим' }
};

const SCENARIO_CURVE_NAME = {
  rcp: 'Снижение мощности и расхода I контура',
  pressure: 'Импульс давления I контура и работа КД',
  sg: 'Переходный процесс по уровню ПГ',
  grid: 'Сброс электрической нагрузки генератора'
};

export default function SessionTimelinePreview({
  mode = 'Тренировка',
  difficulty = 'Средняя',
  scenarioId = 'rcp'
}) {
  const [activePhase, setActivePhase] = useState(1);
  const diff = DIFFICULTY_FACTOR[difficulty] || DIFFICULTY_FACTOR.Средняя;
  const isExam = mode === 'Экзамен';

  const phases = [
    {
      id: 0,
      code: '01',
      short: 'Стабилизация',
      title: 'Выход на номинал',
      time: '0–5 мин',
      detail: 'Установление 100% Nном, проверка показаний БЩУ и подтверждение готовности оператора.'
    },
    {
      id: 1,
      code: '02',
      short: 'Возмущение',
      title: 'Ввод отклонения',
      time: '5–10 мин',
      detail: `${SCENARIO_CURVE_NAME[scenarioId] || 'Ввод отклонения'} (${diff.label.toLowerCase()}).`
    },
    {
      id: 2,
      code: '03',
      short: 'Реакция',
      title: 'Стабилизация оператором',
      time: `10–${10 + diff.windowMin} мин`,
      detail: isExam
        ? `Контрольное окно ${diff.windowMin} мин без подсказок инструктора.`
        : `Управляемая коррекция (${diff.windowMin} мин) с возможностью разбора действий.`
    },
    {
      id: 3,
      code: '04',
      short: 'Разбор',
      title: 'Фиксация итога',
      time: 'Финал',
      detail: 'Завершение смены, сохранение журнала событий и расчёт оценки прохождения.'
    }
  ];

  // Координаты планового профиля нагрузки (единый стиль координатной сетки)
  const w = 480;
  const h = 158;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const yForPct = (pct) => padT + plotH * (1 - (pct - 30) / 80);
  const yNom = yForPct(100);
  const dropPct = Math.max(38, 100 - diff.depth);
  const recPct = isExam ? 96 - diff.depth * 0.14 : 98 - diff.depth * 0.08;
  const dropY = yForPct(dropPct);
  const recoverY = yForPct(recPct);

  const x0 = padL;
  const x1 = padL + plotW * 0.23;
  const x2 = padL + plotW * 0.49;
  const x3 = padL + plotW * 0.76;
  const x4 = padL + plotW;

  const curvePath = `M ${x0} ${yNom.toFixed(1)} L ${x1.toFixed(1)} ${yNom.toFixed(1)} C ${(x1 + 32).toFixed(1)} ${yNom.toFixed(1)}, ${(x2 - 42).toFixed(1)} ${dropY.toFixed(1)}, ${x2.toFixed(1)} ${dropY.toFixed(1)} C ${(x2 + 44).toFixed(1)} ${dropY.toFixed(1)}, ${(x3 - 38).toFixed(1)} ${recoverY.toFixed(1)}, ${x3.toFixed(1)} ${recoverY.toFixed(1)} L ${x4.toFixed(1)} ${recoverY.toFixed(1)}`;
  const areaPath = `${curvePath} L ${x4.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${x0} ${(padT + plotH).toFixed(1)} Z`;

  const phaseZones = [
    { x: x0, w: x1 - x0 },
    { x: x1, w: x2 - x1 },
    { x: x2, w: x3 - x2 },
    { x: x3, w: x4 - x3 }
  ];

  const currentPhase = phases[activePhase] || phases[1];
  const strokeMain = isExam ? '#eab308' : '#38c8ff';

  return (
    <div className="session-chrono">
      <div className="session-chrono-head">
        <div>
          <span className="session-chrono-title">Плановый профиль симуляции</span>
          <small className="session-chrono-disclaimer">Расчётная схема этапов (не живая телеметрия)</small>
        </div>
        <span className="session-chrono-mode" style={{ color: isExam ? 'var(--status-warn)' : 'var(--accent-cyan)' }}>
          {isExam ? 'Экзамен' : 'Тренировка'} · {diff.label}
        </span>
      </div>

      <div className="chrono-svg-wrap">
        <svg
          className="session-chrono-svg"
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label="Плановый профиль этапов предстоящей учебной сессии"
        >
          <defs>
            <linearGradient id="chrono-area-ref" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeMain} stopOpacity="0.24" />
              <stop offset="100%" stopColor={strokeMain} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width={w} height={h} fill="var(--bg-chart-plot)" />

          {/* Горизонтальные линии сетки (100%, 75%, 50%) */}
          {[100, 75, 50].map((val) => {
            const y = yForPct(val);
            return (
              <g key={val}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                  strokeDasharray={val === 100 ? '4 4' : undefined}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontFamily="var(--font-mono)"
                  fontSize="10"
                  fill="var(--chart-axis)"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* Интерактивные области 4 этапов */}
          {phaseZones.map((z, idx) => {
            const isSel = activePhase === idx;
            return (
              <g key={idx} style={{ cursor: 'pointer' }} onClick={() => setActivePhase(idx)}>
                <rect
                  x={z.x}
                  y={padT}
                  width={z.w}
                  height={plotH}
                  fill={isSel ? 'var(--chart-band)' : 'transparent'}
                  stroke={isSel ? 'var(--accent-border)' : 'var(--chart-grid)'}
                  strokeWidth="1"
                />
                <text
                  x={z.x + z.w / 2}
                  y={h - 9}
                  textAnchor="middle"
                  fontFamily="var(--font-sans)"
                  fontSize="10.5"
                  fontWeight={isSel ? '600' : '400'}
                  fill={isSel ? 'var(--accent-cyan)' : 'var(--chart-axis)'}
                >
                  {phases[idx].code} · {phases[idx].short}
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#chrono-area-ref)" pointerEvents="none" />
          <path
            d={curvePath}
            fill="none"
            stroke={strokeMain}
            strokeWidth="2.2"
            strokeLinecap="round"
            pointerEvents="none"
          />

          {/* Ключевые точки этапов */}
          <circle cx={x1} cy={yNom} r="4" fill="#f04b5a" stroke="#081324" strokeWidth="1.5" />
          <circle cx={x2} cy={dropY} r="4.5" fill={strokeMain} stroke="#e8f3ff" strokeWidth="1.5" />
        </svg>
      </div>

      <div className="chrono-phase-tabs">
        {phases.map((ph) => (
          <button
            type="button"
            key={ph.id}
            className={`chrono-phase-btn ${activePhase === ph.id ? 'active' : ''}`}
            onClick={() => setActivePhase(ph.id)}
          >
            <span className="mono">{ph.code}</span>
            <b>{ph.short}</b>
          </button>
        ))}
      </div>

      <div className="chrono-phase-detail" key={currentPhase.id}>
        <div className="chrono-phase-meta">
          <strong>
            Этап {currentPhase.code}: {currentPhase.title}
          </strong>
          <span className="mono">{currentPhase.time}</span>
        </div>
        <p>{currentPhase.detail}</p>
      </div>
    </div>
  );
}
