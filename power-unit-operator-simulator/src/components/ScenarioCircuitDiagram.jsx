// Назначение файла: Интерактивная инженерная SVG-диаграмма очага возмущения для сценариев ВВЭР-1200.
import React, { useState } from 'react';

const SCENARIO_META = {
  rcp: {
    tag: 'ПЕТЛЯ I КОНТУРА · ГЦН-2',
    normalLabel: '4/4 ГЦН · 17 600 кг/с',
    faultLabel: '3/4 ГЦН · 13 200 кг/с',
    effect: 'Снижение циркуляции в петле №2 и рост ΔT активной зоны'
  },
  pressure: {
    tag: 'КОМПЕНСАТОР ДАВЛЕНИЯ · КД',
    normalLabel: 'P1 = 16.20 МПа · AUTO',
    faultLabel: 'P1 > 16.80 МПа · ТЭН 100%',
    effect: 'Перевод КД в ручной режим, включение ТЭН и рост давления'
  },
  sg: {
    tag: 'ПАРОГЕНЕРАТОР · ПГВ-1000М',
    normalLabel: 'Уровень 2.40 м · Норма',
    faultLabel: 'Уровень < 2.05 м · Снижение',
    effect: 'Падение расхода питательной воды и осушение трубного пучка'
  },
  grid: {
    tag: 'ТУРБОГЕНЕРАТОР · ВЫКЛЮЧАТЕЛЬ СЕТИ',
    normalLabel: '1190 МВт · 50.00 Гц · В сети',
    faultLabel: '0 МВт · Сброс нагрузки',
    effect: 'Размыкание выключателя генератора, разгон вала, закрытие СК ТП'
  }
};

export default function ScenarioCircuitDiagram({ scenarioId = 'rcp', compact = false }) {
  const [previewFault, setPreviewFault] = useState(true);
  const id = SCENARIO_META[scenarioId] ? scenarioId : 'rcp';
  const meta = SCENARIO_META[id];

  const isRcpFault = previewFault && id === 'rcp';
  const isPressFault = previewFault && id === 'pressure';
  const isSgFault = previewFault && id === 'sg';
  const isGridFault = previewFault && id === 'grid';

  return (
    <div className={`scn-diagram ${compact ? 'compact' : ''}`}>
      <div className="scn-diagram-bar">
        <span className="scn-diagram-tag">{meta.tag}</span>
        <div className="segmented" role="group" aria-label="Режим предпросмотра схемы сценария">
          <button
            type="button"
            className={`segmented-btn ${!previewFault ? 'selected' : ''}`}
            onClick={() => setPreviewFault(false)}
          >
            Штатно
          </button>
          <button
            type="button"
            className={`segmented-btn ${previewFault ? 'selected' : ''}`}
            onClick={() => setPreviewFault(true)}
          >
            Возмущение
          </button>
        </div>
      </div>

      <div className="mimic-canvas-wrap">
        <svg
          className="scn-diagram-svg"
          viewBox="0 0 460 156"
          role="img"
          aria-label={`Схема развития сценария: ${meta.tag}`}
        >
          <defs>
            <pattern id={`scn-grid-${id}`} width="18" height="18" patternUnits="userSpaceOnUse">
              <path
                d="M 18 0 L 0 0 0 18"
                fill="none"
                stroke="var(--chart-grid)"
                strokeWidth="0.6"
                opacity="0.65"
              />
            </pattern>
          </defs>

          <rect x="0" y="0" width="460" height="156" fill="var(--bg-app)" />
          <rect x="0" y="0" width="460" height="156" fill={`url(#scn-grid-${id})`} />

          {/* Базовые связи I и II контуров */}
          <path d="M 80 66 L 176 66" className="pipe-base pipe-hot" />
          <path
            d="M 80 66 L 176 66"
            className={`pipe-flow pipe-flow-hot ${!isRcpFault ? 'running' : ''}`}
          />
          <path d="M 128 66 L 128 46" className="pipe-base pipe-hot" />
          <path d="M 196 104 L 196 126 L 80 126 L 80 100" className="pipe-base pipe-cold" />
          <path
            d="M 196 104 L 196 126 L 80 126 L 80 100"
            className={`pipe-flow pipe-flow-cold ${!isRcpFault ? 'running' : ''}`}
          />
          <path d="M 218 54 L 218 38 L 306 38 L 306 58" className="pipe-base pipe-steam" />
          <path
            d="M 218 54 L 218 38 L 306 38 L 306 58"
            className={`pipe-flow pipe-flow-steam ${!isGridFault ? 'running' : ''}`}
          />
          <line x1="352" y1="78" x2="380" y2="78" stroke="var(--border-strong)" strokeWidth="4" />
          <line
            x1="418"
            y1="78"
            x2="448"
            y2="78"
            stroke={isGridFault ? 'var(--status-danger)' : 'var(--status-ok)'}
            strokeWidth="2.2"
          />

          {/* Реактор */}
          <g opacity={id === 'rcp' || id === 'pressure' ? 1 : 0.45}>
            <path
              d="M 32 52 C 32 34, 80 34, 80 52 L 80 104 C 80 116, 32 116, 32 104 Z"
              fill="var(--bg-surface-2)"
              stroke={isRcpFault ? 'var(--status-warn)' : 'var(--border-strong)'}
              strokeWidth="1.6"
            />
            <rect
              x="42"
              y="66"
              width="28"
              height="32"
              rx="2"
              fill={isRcpFault ? '#e08632' : '#e0a332'}
              opacity={isRcpFault ? 0.55 : 0.3}
            />
            <text x="56" y="132" textAnchor="middle" className="svg-mini-label">
              Реактор
            </text>
          </g>

          {/* КД (выделен в сценарии pressure) */}
          <g opacity={id === 'pressure' ? 1 : 0.45}>
            <rect
              x="114"
              y="14"
              width="28"
              height="34"
              rx="10"
              fill="var(--bg-surface-2)"
              stroke={isPressFault ? 'var(--status-danger)' : id === 'pressure' ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={id === 'pressure' ? 2 : 1.3}
            />
            <rect
              x="117"
              y={isPressFault ? 22 : 30}
              width="22"
              height={isPressFault ? 23 : 15}
              rx="4"
              fill={isPressFault ? 'var(--status-danger)' : '#4c8dff'}
              opacity="0.55"
              className="suz-rod"
            />
            {isPressFault && (
              <path
                d="M 150 38 L 150 18 M 146 22 L 150 18 L 154 22"
                stroke="var(--status-danger)"
                strokeWidth="1.8"
                fill="none"
              />
            )}
            <text x="128" y="10" textAnchor="middle" className="svg-mini-label">
              КД
            </text>
          </g>

          {/* ГЦН (выделен в сценарии rcp) */}
          <g opacity={id === 'rcp' ? 1 : 0.45}>
            <circle
              cx="138"
              cy="126"
              r="14"
              fill="var(--bg-surface-2)"
              stroke={isRcpFault ? 'var(--status-danger)' : id === 'rcp' ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={id === 'rcp' ? 2 : 1.4}
            />
            <g transform="translate(138, 126)">
              <g className={`impeller ${!isRcpFault ? 'spinning' : ''}`}>
                <line
                  x1="-7"
                  y1="0"
                  x2="7"
                  y2="0"
                  stroke={isRcpFault ? 'var(--status-danger)' : 'var(--status-ok)'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <line
                  x1="0"
                  y1="-7"
                  x2="0"
                  y2="7"
                  stroke={isRcpFault ? 'var(--status-danger)' : 'var(--status-ok)'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>
            </g>
            <text x="138" y="151" textAnchor="middle" className="svg-mini-label">
              {isRcpFault ? 'ГЦН-2 ОТКЛ' : 'ГЦН 4/4'}
            </text>
          </g>

          {/* Парогенератор (выделен в сценарии sg) */}
          <g opacity={id === 'sg' ? 1 : 0.45}>
            <rect
              x="176"
              y="54"
              width="66"
              height="50"
              rx="8"
              fill="var(--bg-surface-2)"
              stroke={isSgFault ? 'var(--status-warn)' : id === 'sg' ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={id === 'sg' ? 2 : 1.4}
            />
            <rect
              x="179"
              y={isSgFault ? 88 : 70}
              width="60"
              height={isSgFault ? 13 : 31}
              rx="4"
              fill={isSgFault ? 'var(--status-warn)' : '#4c8dff'}
              opacity="0.45"
              className="suz-rod"
            />
            {isSgFault && (
              <path
                d="M 252 64 L 252 94 M 248 90 L 252 94 L 256 90"
                stroke="var(--status-warn)"
                strokeWidth="1.8"
                fill="none"
              />
            )}
            <text x="209" y="118" textAnchor="middle" className="svg-mini-label">
              ПГ
            </text>
          </g>

          {/* Турбина */}
          <g opacity={id === 'grid' ? 1 : 0.45}>
            <polygon
              points="290,64 352,54 352,102 290,92"
              fill="var(--bg-surface-2)"
              stroke={isGridFault ? 'var(--status-warn)' : 'var(--border-strong)'}
              strokeWidth="1.5"
            />
            <g transform="translate(322, 78)">
              <g className={`impeller ${!isGridFault ? 'spinning-fast' : ''}`}>
                <line x1="-6" y1="0" x2="6" y2="0" stroke="var(--accent)" strokeWidth="1.8" />
                <line x1="0" y1="-6" x2="0" y2="6" stroke="var(--accent)" strokeWidth="1.8" />
              </g>
            </g>
            <text x="321" y="118" textAnchor="middle" className="svg-mini-label">
              Турбина
            </text>
          </g>

          {/* Генератор и выключатель сети (выделен в сценарии grid) */}
          <g opacity={id === 'grid' ? 1 : 0.45}>
            <rect
              x="380"
              y="60"
              width="38"
              height="36"
              rx="6"
              fill="var(--bg-surface-2)"
              stroke={isGridFault ? 'var(--status-danger)' : id === 'grid' ? 'var(--accent)' : 'var(--border-strong)'}
              strokeWidth={id === 'grid' ? 2 : 1.4}
            />
            <text
              x="399"
              y="83"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize="13"
              fontWeight="700"
              fill={isGridFault ? 'var(--status-danger)' : 'var(--status-ok)'}
            >
              G
            </text>
            {/* Выключатель сети */}
            <rect
              x="426"
              y="70"
              width="16"
              height="16"
              rx="2"
              fill="var(--bg-surface-1)"
              stroke={isGridFault ? 'var(--status-danger)' : 'var(--status-ok)'}
              strokeWidth="1.5"
            />
            {isGridFault ? (
              <line x1="430" y1="82" x2="438" y2="74" stroke="var(--status-danger)" strokeWidth="2" />
            ) : (
              <line x1="430" y1="78" x2="438" y2="78" stroke="var(--status-ok)" strokeWidth="2" />
            )}
            <text x="399" y="118" textAnchor="middle" className="svg-mini-label">
              {isGridFault ? 'Сеть ОТКЛ' : 'Генератор'}
            </text>
          </g>
        </svg>
      </div>

      <div className="scn-diagram-foot">
        <span className={`scn-state-pill ${previewFault ? 'fault' : 'normal'}`}>
          {previewFault ? meta.faultLabel : meta.normalLabel}
        </span>
        <span className="scn-diagram-effect">
          {previewFault ? meta.effect : 'Стационарный номинальный режим 100% Nном'}
        </span>
      </div>
    </div>
  );
}
