// Назначение файла: Интерактивная хронограмма профиля нагрузки предстоящей сессии (эксклюзивно для Планирования).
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
      short: 'Номинал',
      title: 'Стабилизация',
      time: '0–5 мин',
      detail: 'Выход на 100% Nном, проверка показаний БЩУ и готовности оператора.'
    },
    {
      id: 1,
      code: '02',
      short: 'Отказ',
      title: 'Возмущение',
      time: '5–10 мин',
      detail: `${SCENARIO_CURVE_NAME[scenarioId] || 'Ввод отклонения'} (${diff.label.toLowerCase()}).`
    },
    {
      id: 2,
      code: '03',
      short: 'Реакция',
      title: 'Реакция',
      time: `10–${10 + diff.windowMin} мин`,
      detail: isExam
        ? `Строгое экзаменационное окно ${diff.windowMin} мин без подсказок инструктора.`
        : `Управляемая коррекция (${diff.windowMin} мин) с возможностью подсказок инструктора.`
    },
    {
      id: 3,
      code: '04',
      short: 'Разбор',
      title: 'Разбор',
      time: 'Финал',
      detail: 'Фиксация стационарного состояния, сохранение журнала и выставление оценки.'
    }
  ];

  // Строим плавную кривую профиля нагрузки (y=24 -> 100%, y=116 -> 30%)
  const dropY = 28 + diff.depth * 1.45;
  const recoverY = isExam ? 34 + diff.depth * 0.25 : 30 + diff.depth * 0.15;
  const curvePath = `M 24 30 L 106 30 C 138 30, 154 ${dropY.toFixed(1)}, 196 ${dropY.toFixed(1)} C 242 ${dropY.toFixed(1)}, 268 ${recoverY.toFixed(1)}, 316 ${recoverY.toFixed(1)} L 416 ${recoverY.toFixed(1)}`;
  const areaPath = `${curvePath} L 416 122 L 24 122 Z`;

  const phaseZones = [
    { x: 24, w: 82 },
    { x: 106, w: 96 },
    { x: 202, w: 114 },
    { x: 316, w: 100 }
  ];

  const currentPhase = phases[activePhase] || phases[1];

  return (
    <div className="session-chrono">
      <div className="session-chrono-head">
        <span>Профиль нагрузки сессии</span>
        <span className="mono" style={{ color: isExam ? 'var(--status-warn)' : 'var(--accent)' }}>
          {isExam ? 'ЭКЗАМЕН · БЕЗ ПОДСКАЗОК' : 'ТРЕНИРОВКА · УПРАВЛЯЕМАЯ'}
        </span>
      </div>

      <div className="mimic-canvas-wrap">
        <svg
          className="session-chrono-svg"
          viewBox="0 0 440 144"
          role="img"
          aria-label="Интерактивная хронограмма фаз планируемой учебной сессии"
        >
          <defs>
            <linearGradient id="chrono-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isExam ? '#e06d2b' : '#3fa8b5'} stopOpacity="0.28" />
              <stop offset="100%" stopColor={isExam ? '#e06d2b' : '#3fa8b5'} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="440" height="144" fill="var(--bg-blueprint)" />

          {/* Кликабельные зоны 4 фаз */}
          {phaseZones.map((z, idx) => (
            <g
              key={idx}
              style={{ cursor: 'pointer' }}
              onClick={() => setActivePhase(idx)}
            >
              <rect
                x={z.x}
                y="12"
                width={z.w}
                height="110"
                fill={activePhase === idx ? 'var(--accent-subtle)' : 'transparent'}
                stroke="var(--chart-grid)"
                strokeWidth="1"
              />
              <text
                x={z.x + z.w / 2}
                y="136"
                textAnchor="middle"
                fontFamily="var(--font-mono)"
                fontSize="9.5"
                fill={activePhase === idx ? 'var(--text-primary)' : 'var(--text-muted)'}
              >
                {phases[idx].code} {phases[idx].title}
              </text>
            </g>
          ))}

          {/* Линия номинала 100% */}
          <line
            x1="24"
            y1="30"
            x2="416"
            y2="30"
            stroke="var(--status-ok)"
            strokeWidth="1"
            strokeDasharray="3 4"
            opacity="0.55"
          />

          {/* Площадь и кривая */}
          <path d={areaPath} fill="url(#chrono-area)" pointerEvents="none" />
          <path
            d={curvePath}
            fill="none"
            stroke={isExam ? 'var(--accent)' : 'var(--telemetry)'}
            strokeWidth="2.4"
            strokeLinecap="round"
            pointerEvents="none"
          />

          {/* Маркер точки ввода возмущения */}
          <circle cx="106" cy="30" r="4" fill="var(--status-danger)" />
          <circle cx="196" cy={dropY} r="4" fill={isExam ? 'var(--accent)' : 'var(--telemetry)'} />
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

      <div className="chrono-phase-detail">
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
