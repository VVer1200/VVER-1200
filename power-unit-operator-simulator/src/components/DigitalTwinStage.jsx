// Назначение файла: Интерактивная объёмная сцена энергоблока ВВЭР-1200 с выносками узлов, фильтрацией слоёв, масштабом и переключением на техсхему.
import React, { useMemo, useRef, useState } from 'react';
import PlantMimic from './PlantMimic';
import UiIcon from './UiIcon';

export function buildPlantNodes(telemetry = {}) {
  const power = Number(telemetry.power ?? 100);
  const powerMW = Number(telemetry.powerMW ?? 3200);
  const p1 = Number(telemetry.primaryPressure ?? 16.2);
  const tOut = Number(telemetry.outletTemp ?? 328.9);
  const tIn = Number(telemetry.inletTemp ?? 298.2);
  const sgLevel = Number(telemetry.sgLevel ?? 2.4);
  const p2 = Number(telemetry.secondaryPressure ?? 7.0);
  const electric = Number(telemetry.electric ?? 1190);
  const rpm = Number(telemetry.rpm ?? 3000);
  const freq = Number(telemetry.freq ?? 50.0);
  const flow = Number(telemetry.flowPrimKgS ?? 17600);
  const pzrLevel = Number(telemetry.levelPzrM ?? 8.52);
  const rcpStates = Array.isArray(telemetry.rcpStates) ? telemetry.rcpStates : [true, true, true, true];
  const activeRcp = rcpStates.filter(Boolean).length;
  const scram = Boolean(telemetry.scramActive);
  const gridClosed = telemetry.gridBreakerClosed !== false;
  const valvesOpen = telemetry.turbineStopValvesOpen !== false;

  const reactorState = scram ? 'danger' : power < 95 ? 'warning' : 'ok';
  const pzrState = p1 > 16.6 || p1 < 15.0 ? 'warning' : 'ok';
  const rcpState = activeRcp < 3 ? 'danger' : activeRcp < 4 ? 'warning' : 'ok';
  const sgState = sgLevel < 2.2 || sgLevel > 2.6 ? 'warning' : 'ok';
  const turbineState = !valvesOpen || rpm < 2900 ? 'warning' : 'ok';
  const genState = !gridClosed ? 'danger' : 'ok';

  return {
    reactor: {
      id: 'reactor',
      title: 'Реактор ВВЭР-1200',
      short: 'Реактор',
      circuit: 'I контур · Гермооболочка',
      layer: 'primary',
      value: power.toFixed(1),
      unit: '% Nном',
      state: reactorState,
      target: { x: 31.8, y: 55.2 },
      callout: { x: 14.5, y: 17.5 },
      contour: { cx: 31.8, cy: 52.0, rx: 8.6, ry: 15.8 },
      desc: 'Корпусной водо-водяной реактор учебной модели энергоблока. Тепловая мощность отводится четырьмя циркуляционными петлями I контура.',
      metrics: [
        ['Тепловая мощность', `${powerMW.toFixed(0)} МВт`],
        ['T на выходе АЗ', `${tOut.toFixed(1)} °C`],
        ['Подогрев ΔT', `${(tOut - tIn).toFixed(1)} °C`]
      ]
    },
    pzr: {
      id: 'pzr',
      title: 'Компенсатор давления',
      short: 'КД',
      circuit: 'I контур · Стабилизация P1',
      layer: 'primary',
      value: p1.toFixed(2),
      unit: 'МПа',
      state: pzrState,
      target: { x: 28.8, y: 51.0 },
      callout: { x: 14.5, y: 78.5 },
      contour: { cx: 28.8, cy: 50.8, rx: 3.6, ry: 7.4 },
      desc: 'Поддержание рабочего давления в первом контуре (15.5–16.6 МПа) за счёт регулирования мощности ТЭН и впрыска.',
      metrics: [
        ['Давление I контура', `${p1.toFixed(2)} МПа`],
        ['Уровень воды в КД', `${pzrLevel.toFixed(2)} м`],
        ['Допустимый диапазон', '15.5–16.6 МПа']
      ]
    },
    rcp: {
      id: 'rcp',
      title: 'Главные циркуляционные насосы',
      short: 'ГЦН 1–4',
      circuit: 'I контур · 4 петли',
      layer: 'primary',
      value: `${activeRcp} / 4`,
      unit: 'в работе',
      state: rcpState,
      target: { x: 35.4, y: 54.8 },
      callout: { x: 37.0, y: 86.0 },
      contour: { cx: 35.4, cy: 54.0, rx: 4.5, ry: 7.5 },
      desc: 'Принудительная циркуляция теплоносителя I контура через активную зону реактора и трубные пучки парогенераторов.',
      metrics: [
        ['Насосы в работе', `${activeRcp} из 4`],
        ['Расход теплоносителя', `${flow.toFixed(0)} кг/с`],
        ['T на входе АЗ', `${tIn.toFixed(1)} °C`]
      ]
    },
    sg: {
      id: 'sg',
      title: 'Парогенераторы ПГВ-1000М',
      short: 'Парогенератор',
      circuit: 'Граница I / II контуров',
      layer: 'secondary',
      value: sgLevel.toFixed(2),
      unit: 'м',
      state: sgState,
      target: { x: 45.2, y: 52.8 },
      callout: { x: 41.0, y: 15.0 },
      contour: { cx: 44.8, cy: 51.5, rx: 7.8, ry: 7.2 },
      desc: 'Теплообмен между первым и вторым контурами с выработкой сухого насыщенного пара для паровой турбины.',
      metrics: [
        ['Уровень воды в ПГ', `${sgLevel.toFixed(2)} м`],
        ['Давление пара II к.', `${p2.toFixed(2)} МПа`],
        ['Норма уровня', '2.20–2.60 м']
      ]
    },
    turbine: {
      id: 'turbine',
      title: 'Паровая турбина К-1200',
      short: 'Турбина',
      circuit: 'II контур · Машинный зал',
      layer: 'secondary',
      value: `${rpm}`,
      unit: 'об/мин',
      state: turbineState,
      target: { x: 56.5, y: 45.5 },
      callout: { x: 60.5, y: 14.5 },
      contour: { cx: 56.8, cy: 45.2, rx: 12.2, ry: 9.8 },
      desc: 'Паровая турбина, преобразующая энергию пара второго контура в механическое вращение вала генератора.',
      metrics: [
        ['Частота вращения', `${rpm} об/мин`],
        ['Стопорные клапаны', valvesOpen ? 'Открыты' : 'Закрыты'],
        ['Давление пара II к.', `${p2.toFixed(2)} МПа`]
      ]
    },
    condenser: {
      id: 'condenser',
      title: 'Градирня и конденсатор',
      short: 'Охлаждение II к.',
      circuit: 'II контур · Отвод тепла',
      layer: 'secondary',
      value: p2.toFixed(2),
      unit: 'МПа пара',
      state: 'ok',
      target: { x: 70.5, y: 36.5 },
      callout: { x: 84.5, y: 18.0 },
      contour: { cx: 70.6, cy: 33.8, rx: 7.2, ry: 16.8 },
      desc: 'Конденсация отработавшего пара турбины и отвод остаточного тепла через башенную испарительную градирню.',
      metrics: [
        ['Давление II контура', `${p2.toFixed(2)} МПа`],
        ['Уровень в ПГ', `${sgLevel.toFixed(2)} м`],
        ['Состояние контура', 'Циркуляция в норме']
      ]
    },
    generator: {
      id: 'generator',
      title: 'Турбогенератор и ОРУ',
      short: 'Выдача в сеть',
      circuit: 'Выдача электрической мощности',
      layer: 'secondary',
      value: `${electric}`,
      unit: 'МВт',
      state: genState,
      target: { x: 75.8, y: 59.5 },
      callout: { x: 81.5, y: 83.5 },
      contour: { cx: 76.2, cy: 59.8, rx: 10.6, ry: 9.2 },
      desc: 'Синхронный турбогенератор и распределительное устройство выдачи электроэнергии во внешнюю энергосистему.',
      metrics: [
        ['Электрическая мощность', `${electric} МВт`],
        ['Частота сети', `${freq.toFixed(2)} Гц`],
        ['Выключатель ГВ', gridClosed ? 'Включён (в сети)' : 'Разомкнут']
      ]
    }
  };
}

const STATE_STROKE = {
  ok: '#38c8ff',
  warning: '#eab308',
  danger: '#f04b5a'
};

export default function DigitalTwinStage({
  telemetry = {},
  selectedId,
  onSelectNode,
  nodes
}) {
  const [viewMode, setViewMode] = useState('iso'); // 'iso' | '2d'
  const [layer, setLayer] = useState('all'); // 'all' | 'primary' | 'secondary'
  const [paused, setPaused] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const nodeList = useMemo(() => Object.values(nodes), [nodes]);
  const activeId = hoveredId || selectedId;
  const activeNode = nodes[activeId] || nodes.reactor;

  const isPrimaryVisible = layer === 'all' || layer === 'primary';
  const isSecondaryVisible = layer === 'all' || layer === 'secondary';

  const handleZoom = (delta) => {
    setZoom((prev) => {
      const next = Math.max(0.95, Math.min(1.85, Number((prev + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('[data-hotspot="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const limit = zoom > 1 ? 140 * zoom : 36;
    setPan({
      x: Math.max(-limit, Math.min(limit, dragRef.current.origX + dx)),
      y: Math.max(-limit * 0.7, Math.min(limit * 0.7, dragRef.current.origY + dy))
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div className="hud-stage twin-stage-shell">
      <div className="twin-stage-bar">
        <div className="segmented" role="tablist" aria-label="Представление энергоблока">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'iso'}
            className={`segmented-btn ${viewMode === 'iso' ? 'selected' : ''}`}
            onClick={() => setViewMode('iso')}
          >
            Объёмная модель
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === '2d'}
            className={`segmented-btn ${viewMode === '2d' ? 'selected' : ''}`}
            onClick={() => setViewMode('2d')}
          >
            Технологическая схема
          </button>
        </div>

        <div className="twin-stage-controls">
          <div className="segmented" role="tablist" aria-label="Фильтр контуров модели">
            {[
              ['all', 'Все контуры'],
              ['primary', 'I контур'],
              ['secondary', 'II контур и сеть']
            ].map(([id, label]) => (
              <button
                type="button"
                role="tab"
                aria-selected={layer === id}
                key={id}
                className={`segmented-btn ${layer === id ? 'selected' : ''}`}
                onClick={() => setLayer(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="twin-zoom-group" aria-label="Управление сценой">
            {viewMode === 'iso' && (
              <>
                <button
                  type="button"
                  className="twin-ctrl-btn"
                  onClick={() => handleZoom(-0.15)}
                  title="Уменьшить масштаб"
                  aria-label="Уменьшить масштаб"
                >
                  −
                </button>
                <button
                  type="button"
                  className="twin-ctrl-btn mono"
                  onClick={handleResetView}
                  title="Сбросить масштаб и положение"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  className="twin-ctrl-btn"
                  onClick={() => handleZoom(0.15)}
                  title="Увеличить масштаб"
                  aria-label="Увеличить масштаб"
                >
                  +
                </button>
              </>
            )}
            <button
              type="button"
              className={`twin-ctrl-btn ${paused ? 'active' : ''}`}
              onClick={() => setPaused((v) => !v)}
              aria-pressed={paused}
              title={paused ? 'Возобновить индикацию потоков' : 'Пауза индикации потоков'}
            >
              <UiIcon name={paused ? 'play' : 'pause'} size={13} />
              {viewMode === '2d' && <span style={{ marginLeft: '6px' }}>{paused ? 'Пуск' : 'Пауза'}</span>}
            </button>
          </div>
        </div>
      </div>

      {viewMode === '2d' ? (
        <div className="twin-2d-viewport">
          <PlantMimic
            telemetry={telemetry}
            selectedId={selectedId}
            onSelectNode={onSelectNode}
            layer={layer}
            flowOn={!paused}
            embedded
          />
        </div>
      ) : (
        <div
          className="twin-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <div
            className="twin-camera-plane"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`
            }}
          >
            <img
              src="/assets/twin/vver1200-plant-twin.jpg"
              alt="Объёмная модель учебной установки энергоблока ВВЭР-1200"
              className="twin-render-img"
              draggable={false}
            />

            <svg
              className="twin-hud-svg"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {/* Индикация потоков I и II контуров */}
              <path
                d="M 31.8 55.2 L 35.4 54.8 L 41.0 52.8 L 45.2 52.8"
                fill="none"
                stroke="#38c8ff"
                strokeWidth={activeNode.layer === 'primary' ? '0.44' : '0.28'}
                strokeDasharray="1.3 1.0"
                opacity={isPrimaryVisible ? 0.88 : 0.14}
                className={paused ? '' : 'twin-flow-anim'}
              />

              <path
                d="M 45.2 52.8 L 51.8 49.4 L 56.5 45.5 L 65.4 42.0 L 70.5 36.5"
                fill="none"
                stroke="#49dfdf"
                strokeWidth={activeNode.layer === 'secondary' ? '0.42' : '0.26'}
                strokeDasharray="1.4 1.0"
                opacity={isSecondaryVisible ? 0.82 : 0.14}
                className={paused ? '' : 'twin-flow-anim'}
              />

              <path
                d="M 60.5 48.5 L 68.5 55.0 L 75.8 59.5 L 86.2 51.0"
                fill="none"
                stroke={telemetry.gridBreakerClosed !== false ? '#22c58b' : '#f04b5a'}
                strokeWidth="0.34"
                strokeDasharray={telemetry.gridBreakerClosed !== false ? '1.1 1.0' : '0.7 0.7'}
                opacity={isSecondaryVisible ? 0.85 : 0.14}
                className={paused || telemetry.gridBreakerClosed === false ? '' : 'twin-flow-anim'}
              />

              {/* Аккуратный голубой контур выбранного узла */}
              {activeNode && (
                <ellipse
                  cx={activeNode.contour.cx}
                  cy={activeNode.contour.cy}
                  rx={activeNode.contour.rx}
                  ry={activeNode.contour.ry}
                  fill="rgba(56, 200, 255, 0.08)"
                  stroke={STATE_STROKE[activeNode.state] || '#38c8ff'}
                  strokeWidth="0.32"
                  strokeDasharray="1.1 0.8"
                />
              )}

              {/* Соединительные линии выносок */}
              {nodeList.map((node) => {
                const visible =
                  layer === 'all' ||
                  (layer === 'primary' && node.layer === 'primary') ||
                  (layer === 'secondary' && node.layer === 'secondary');
                const isSelected = node.id === selectedId;
                const isHovered = node.id === hoveredId;
                const strokeColor =
                  isSelected || isHovered
                    ? STATE_STROKE[node.state] || '#38c8ff'
                    : 'rgba(145, 169, 195, 0.45)';
                return (
                  <g key={node.id} opacity={visible ? 1 : 0.16}>
                    <line
                      x1={node.target.x}
                      y1={node.target.y}
                      x2={node.callout.x}
                      y2={node.callout.y}
                      stroke={strokeColor}
                      strokeWidth={isSelected || isHovered ? '0.28' : '0.18'}
                    />
                    <circle
                      cx={node.target.x}
                      cy={node.target.y}
                      r={isSelected ? '0.88' : '0.58'}
                      fill={STATE_STROKE[node.state] || '#38c8ff'}
                      stroke="#050d1b"
                      strokeWidth="0.22"
                    />
                    {isSelected && (
                      <circle
                        cx={node.target.x}
                        cy={node.target.y}
                        r="1.75"
                        fill="none"
                        stroke={STATE_STROKE[node.state] || '#38c8ff'}
                        strokeWidth="0.22"
                        opacity="0.72"
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Интерактивные выноски узлов */}
            {nodeList.map((node) => {
              const visible =
                layer === 'all' ||
                (layer === 'primary' && node.layer === 'primary') ||
                (layer === 'secondary' && node.layer === 'secondary');
              const isSelected = node.id === selectedId;
              return (
                <button
                  type="button"
                  key={node.id}
                  data-hotspot="true"
                  className={`twin-callout ${node.state} ${isSelected ? 'selected' : ''} ${
                    visible ? '' : 'dimmed'
                  }`}
                  style={{ left: `${node.callout.x}%`, top: `${node.callout.y}%` }}
                  onClick={() => onSelectNode(node.id)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  aria-pressed={isSelected}
                >
                  <span className="twin-callout-top">
                    <i className={`twin-callout-dot ${node.state}`} />
                    <span className="twin-callout-name">{node.short}</span>
                  </span>
                  <span className="twin-callout-readout">
                    <b className="mono">{node.value}</b>
                    <small>{node.unit}</small>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="twin-viewport-hint">
            <span>Клик по узлу — выбор оборудования · Перетаскивание и масштаб — обзор модели</span>
            <span className="twin-viewport-active">{activeNode.title}</span>
          </div>
        </div>
      )}
    </div>
  );
}
