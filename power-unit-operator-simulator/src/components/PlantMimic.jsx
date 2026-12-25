// Назначение файла: Интерактивная инженерная SVG-визуализация энергоблока ВВЭР-1200 с живыми контурами, анимацией и инспектором узлов.
import React, { useState } from 'react';
import UiIcon from './UiIcon';

const NODES = {
  reactor: {
    id: 'reactor',
    code: 'I КОНТУР · ВВЭР-1200',
    name: 'Реакторная установка',
    desc: 'Активная зона, органы регулирования СУЗ и съём тепловой мощности'
  },
  pzr: {
    id: 'pzr',
    code: 'I КОНТУР · КД',
    name: 'Компенсатор давления',
    desc: 'Стабилизация давления первого контура (ТЭНы и впрыск)'
  },
  sg: {
    id: 'sg',
    code: 'ТЕПЛООБМЕН · ПГВ-1000М',
    name: 'Парогенератор',
    desc: 'Передача тепла от первого контура ко второму и генерация пара'
  },
  rcp: {
    id: 'rcp',
    code: 'I КОНТУР · ГЦН 1–4',
    name: 'Главные циркуляционные насосы',
    desc: 'Принудительная циркуляция теплоносителя через четыре петли I контура'
  },
  turbine: {
    id: 'turbine',
    code: 'II КОНТУР · К-1200-6.8/50',
    name: 'Паровая турбина',
    desc: 'Преобразование энергии пара в механическое вращение вала'
  },
  generator: {
    id: 'generator',
    code: 'ВЫДАЧА В СЕТЬ · ТЗВ-1200',
    name: 'Турбогенератор и сеть',
    desc: 'Генерация электрической мощности и синхронизация с энергосистемой'
  }
};

export default function PlantMimic({ telemetry = {} }) {
  const [selected, setSelected] = useState('reactor');
  const [flowOn, setFlowOn] = useState(true);
  const [layer, setLayer] = useState('all'); // 'all' | 'primary' | 'secondary'

  const pumps =
    Array.isArray(telemetry.rcpStates) && telemetry.rcpStates.length === 4
      ? telemetry.rcpStates
      : [true, true, true, true];
  const activeRcp = pumps.filter(Boolean).length;

  const power = Number(telemetry.power ?? 100);
  const powerMW = Number(telemetry.powerMW ?? 3200);
  const pPrim = Number(telemetry.primaryPressure ?? 16.2);
  const tOut = Number(telemetry.outletTemp ?? 328.9);
  const tIn = Number(telemetry.inletTemp ?? 298.2);
  const deltaT = Number(telemetry.deltaT ?? 30.7);
  const sgLevel = Number(telemetry.sgLevel ?? 2.4);
  const pSec = Number(telemetry.secondaryPressure ?? 7.0);
  const pzrLevel = Number(telemetry.levelPzrM ?? 8.52);
  const flowKgS = Number(telemetry.flowPrimKgS ?? 17600);
  const rpm = Number(telemetry.rpm ?? 3000);
  const electric = Number(telemetry.electric ?? 1190);
  const freq = typeof telemetry.freq === 'number' ? telemetry.freq.toFixed(2) : telemetry.freq || '50.00';

  const scram = Boolean(telemetry.scramActive);
  const turbineOpen = telemetry.turbineStopValvesOpen !== false;
  const gridClosed = telemetry.gridBreakerClosed !== false;
  const primaryFlowActive = flowOn && activeRcp > 0;
  const secondaryFlowActive = flowOn && turbineOpen && power > 2;
  const turbineSpinning = flowOn && rpm > 60;

  // Уровень заполнения активной зоны и положение стержней СУЗ
  const rodPct = scram ? 0 : Math.max(0, Math.min(100, Number(telemetry.rodPosActual ?? power * 0.82)));
  const rodDropY = 82 + ((100 - rodPct) / 100) * 58; // 82 (верх) -> 140 (полный сброс)
  const coreHeatRatio = Math.max(0.08, Math.min(1, power / 110));

  // Динамический уровень воды в парогенераторе (диапазон 1.5..3.0 м)
  const sgRatio = Math.max(0.15, Math.min(0.88, (sgLevel - 1.4) / 1.6));
  const sgWaterH = Math.round(sgRatio * 74);
  const sgWaterY = 198 - sgWaterH;

  // Динамический уровень в компенсаторе давления (диапазон 4..12 м)
  const pzrRatio = Math.max(0.2, Math.min(0.85, (pzrLevel - 3) / 9));
  const pzrWaterH = Math.round(pzrRatio * 52);
  const pzrWaterY = 104 - pzrWaterH;

  const isPrimaryDim = layer === 'secondary';
  const isSecondaryDim = layer === 'primary';

  const activeNode = NODES[selected] || NODES.reactor;

  const inspectorMetrics = {
    reactor: [
      ['Тепловая мощность', `${power.toFixed(1)} % (${powerMW.toFixed(0)} МВт)`],
      ['T выхода / входа АЗ', `${tOut.toFixed(1)} / ${tIn.toFixed(1)} °C (ΔT ${deltaT.toFixed(1)} °C)`],
      ['Положение СУЗ / АЗ-1', scram ? 'СБРОС АЗ-1' : `${rodPct.toFixed(0)} % · Штатно`]
    ],
    pzr: [
      ['Давление I контура', `${pPrim.toFixed(2)} МПа`],
      ['Уровень в КД', `${pzrLevel.toFixed(2)} м`],
      ['Режим регулятора КД', telemetry.pzrControlMode || 'AUTO']
    ],
    sg: [
      ['Уровень воды в ПГ', `${sgLevel.toFixed(2)} м`],
      ['Давление пара II к.', `${pSec.toFixed(2)} МПа`],
      ['Режим питания ПГ', telemetry.fwControlMode || 'AUTO']
    ],
    rcp: [
      ['Активные насосы', `${activeRcp} из 4 в работе`],
      ['Расход I контура', `${flowKgS} кг/с`],
      ['Состояние петель', pumps.map((on, i) => `ГЦН-${i + 1}: ${on ? 'ВКЛ' : 'ОТКЛ'}`).join(' · ')]
    ],
    turbine: [
      ['Частота вращения', `${rpm} об/мин`],
      ['Стопорные клапаны', turbineOpen ? 'Открыты' : 'Закрыты (СК ТП)'],
      ['Давление свежего пара', `${pSec.toFixed(2)} МПа`]
    ],
    generator: [
      ['Активная мощность', `${electric} МВт`],
      ['Частота сети', `${freq} Гц`],
      ['Выключатель генератора', gridClosed ? 'Включён в сеть' : 'Отключён от сети']
    ]
  }[selected] || [];

  const handleNodeKey = (id) => (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelected(id);
    }
  };

  return (
    <div className={`mimic-stage ${flowOn ? 'anim-on' : 'anim-off'}`}>
      {/* Верхняя панель управления мнемосхемой */}
      <div className="mimic-toolbar">
        <div className="segmented" role="tablist" aria-label="Слои контуров энергоблока">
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

        <div className="mimic-toolbar-right">
          <span className="mimic-legend">
            <i className="leg-dot hot" /> Горячая
            <i className="leg-dot cold" /> Холодная
            <i className="leg-dot steam" /> Пар
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFlowOn((v) => !v)}
            aria-pressed={flowOn}
          >
            <UiIcon name={flowOn ? 'pause' : 'play'} size={13} />
            {flowOn ? 'Пауза' : 'Анимация'}
          </button>
        </div>
      </div>

      {/* Интерактивная инженерная SVG-визуализация энергоблока ВВЭР-1200 */}
      <div className="mimic-canvas-wrap">
        <svg
          className="mimic-svg"
          viewBox="0 0 920 336"
          role="img"
          aria-label="Интерактивная технологическая мнемосхема энергоблока ВВЭР-1200"
        >
          <defs>
            {/* Тонкая инженерная сетка фона */}
            <pattern id="vver-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="var(--chart-grid)"
                strokeWidth="0.7"
                opacity="0.65"
              />
            </pattern>
            {/* Градиент активной зоны реактора */}
            <linearGradient id="core-heat" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={scram ? '#eb5757' : '#e08632'} stopOpacity={scram ? 0.45 : 0.65} />
              <stop offset="100%" stopColor={scram ? '#eb5757' : '#e0a332'} stopOpacity={scram ? 0.12 : 0.2} />
            </linearGradient>
            {/* Вода в парогенераторе и КД */}
            <linearGradient id="water-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4c8dff" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#2865d4" stopOpacity="0.58" />
            </linearGradient>
            {/* Корпус оборудования */}
            <linearGradient id="vessel-metal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--bg-surface-2)" />
              <stop offset="50%" stopColor="var(--bg-surface-3)" />
              <stop offset="100%" stopColor="var(--bg-surface-2)" />
            </linearGradient>
          </defs>

          {/* Фон чертежа */}
          <rect x="0" y="0" width="920" height="336" rx="6" fill="var(--bg-app)" />
          <rect x="0" y="0" width="920" height="336" rx="6" fill="url(#vver-grid)" />

          {/* Зона гермооболочки реакторного отделения (I контур) */}
          <g className={isPrimaryDim ? 'mimic-dim' : ''}>
            <path
              d="M 24 316 L 24 88 C 24 30, 424 30, 424 88 L 424 316 Z"
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="1.2"
              strokeDasharray="6 4"
            />
            <text x="38" y="34" className="svg-zone-label">
              ГЕРМООБОЛОЧКА · I КОНТУР (РАДИОАКТИВНЫЙ)
            </text>
          </g>

          {/* Зона машинного зала (II контур) */}
          <g className={isSecondaryDim ? 'mimic-dim' : ''}>
            <rect
              x="442"
              y="46"
              width="454"
              height="270"
              rx="6"
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="1.2"
              strokeDasharray="6 4"
            />
            <text x="456" y="34" className="svg-zone-label">
              МАШИННЫЙ ЗАЛ · II КОНТУР И ВЫДАЧА МОЩНОСТИ
            </text>
          </g>

          {/* ==================== ТРУБОПРОВОДЫ I КОНТУРА ==================== */}
          <g className={isPrimaryDim ? 'mimic-dim' : ''}>
            {/* Горячая нитка: Реактор -> ПГ */}
            <path
              d="M 152 142 L 294 142"
              className="pipe-base pipe-hot"
            />
            <path
              d="M 152 142 L 294 142"
              className={`pipe-flow pipe-flow-hot ${primaryFlowActive ? 'running' : ''}`}
            />
            <text x="223" y="132" textAnchor="middle" className="svg-pipe-caption">
              {tOut.toFixed(1)} °C
            </text>

            {/* Дыхательный трубопровод к КД */}
            <path d="M 222 142 L 222 106" className="pipe-base pipe-hot" />

            {/* Холодная нитка: ПГ -> ГЦН -> Реактор */}
            <path
              d="M 332 198 L 332 252 L 266 252 M 214 252 L 152 252 L 152 204"
              className="pipe-base pipe-cold"
            />
            <path
              d="M 332 198 L 332 252 L 152 252 L 152 204"
              className={`pipe-flow pipe-flow-cold ${primaryFlowActive ? 'running' : ''}`}
            />
            <text x="186" y="242" textAnchor="middle" className="svg-pipe-caption">
              {tIn.toFixed(1)} °C
            </text>
          </g>

          {/* ==================== ТРУБОПРОВОДЫ II КОНТУРА ==================== */}
          <g className={isSecondaryDim ? 'mimic-dim' : ''}>
            {/* Паропровод: ПГ -> Стопорный клапан -> Турбина */}
            <path
              d="M 358 118 L 358 92 L 542 92 L 542 126"
              className="pipe-base pipe-steam"
            />
            <path
              d="M 358 118 L 358 92 L 542 92 L 542 126"
              className={`pipe-flow pipe-flow-steam ${secondaryFlowActive ? 'running' : ''}`}
            />
            <text x="456" y="82" textAnchor="middle" className="svg-pipe-caption">
              Пар {pSec.toFixed(2)} МПа
            </text>

            {/* Стопорный клапан турбины (СК ТП) */}
            <g transform="translate(486, 92)">
              <polygon
                points="-10,-7 0,0 -10,7"
                fill={turbineOpen ? 'var(--status-ok)' : 'var(--status-danger)'}
              />
              <polygon
                points="10,-7 0,0 10,7"
                fill={turbineOpen ? 'var(--status-ok)' : 'var(--status-danger)'}
              />
              <text x="0" y="19" textAnchor="middle" className="svg-mini-label">
                СК ТП
              </text>
            </g>

            {/* Конденсатно-питательный тракт: Турбина -> Конденсатор -> ПГ */}
            <path
              d="M 594 186 L 594 252 L 386 252 L 386 198"
              className="pipe-base pipe-cold"
            />
            <path
              d="M 594 186 L 594 252 L 386 252 L 386 198"
              className={`pipe-flow pipe-flow-cold ${secondaryFlowActive ? 'running' : ''}`}
            />

            {/* Конденсатор под турбиной */}
            <g transform="translate(544, 232)">
              <rect
                x="0"
                y="0"
                width="100"
                height="34"
                rx="4"
                fill="var(--bg-surface-2)"
                stroke="var(--border-default)"
                strokeWidth="1.2"
              />
              <path
                d="M 14 12 Q 26 6 38 12 T 62 12 T 86 12 M 14 22 Q 26 16 38 22 T 62 22 T 86 22"
                fill="none"
                stroke="#4c8dff"
                strokeWidth="1.2"
                opacity="0.7"
              />
              <text x="50" y="48" textAnchor="middle" className="svg-mini-label">
                Конденсатор · Питательная вода
              </text>
            </g>

            {/* Механический вал Турбина -> Генератор */}
            <line
              x1="654"
              y1="154"
              x2="718"
              y2="154"
              stroke="var(--border-strong)"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <line
              x1="654"
              y1="154"
              x2="718"
              y2="154"
              className={`shaft-spin ${turbineSpinning ? 'running' : ''}`}
            />

            {/* Линия выдачи мощности в энергосистему + Выключатель */}
            <line
              x1="802"
              y1="154"
              x2="880"
              y2="154"
              stroke={gridClosed ? 'var(--status-ok)' : 'var(--status-danger)'}
              strokeWidth="2.5"
            />
            <g transform="translate(838, 154)">
              <rect
                x="-11"
                y="-11"
                width="22"
                height="22"
                rx="3"
                fill="var(--bg-surface-1)"
                stroke={gridClosed ? 'var(--status-ok)' : 'var(--status-danger)'}
                strokeWidth="1.6"
              />
              {gridClosed ? (
                <line x1="-6" y1="0" x2="6" y2="0" stroke="var(--status-ok)" strokeWidth="2.2" />
              ) : (
                <line x1="-5" y1="5" x2="5" y2="-5" stroke="var(--status-danger)" strokeWidth="2.2" />
              )}
              <text x="0" y="25" textAnchor="middle" className="svg-mini-label">
                {gridClosed ? 'В сети' : 'Откл.'}
              </text>
            </g>
            {/* Опора ЛЭП */}
            <g transform="translate(876, 134)" stroke="var(--text-muted)" strokeWidth="1.4" fill="none">
              <path d="M 4 40 L 8 4 L 12 40 M 2 14 L 14 14 M 0 24 L 16 24" />
            </g>
          </g>

          {/* ==================== УЗЕЛ 1: РЕАКТОР ВВЭР-1200 ==================== */}
          <g
            className={`svg-node ${selected === 'reactor' ? 'selected' : ''} ${scram ? 'alert' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
            onClick={() => setSelected('reactor')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел Реактор"
            onKeyDown={handleNodeKey('reactor')}
          >
            {/* Приводы СУЗ на крышке */}
            <line x1="88" y1="54" x2="88" y2="82" stroke="var(--border-strong)" strokeWidth="2.5" />
            <line x1="104" y1="48" x2="104" y2="82" stroke="var(--border-strong)" strokeWidth="2.5" />
            <line x1="120" y1="54" x2="120" y2="82" stroke="var(--border-strong)" strokeWidth="2.5" />

            {/* Корпус реактора */}
            <path
              d="M 56 106 C 56 76, 152 76, 152 106 L 152 214 C 152 234, 56 234, 56 214 Z"
              fill="url(#vessel-metal)"
              className="node-shell"
              strokeWidth="2"
            />
            {/* Активная зона (ТВС) */}
            <rect
              x="70"
              y="138"
              width="68"
              height="68"
              rx="4"
              fill="url(#core-heat)"
              stroke={scram ? 'var(--status-danger)' : 'var(--status-warn)'}
              strokeWidth="1.1"
              opacity={0.35 + coreHeatRatio * 0.65}
            />
            {/* Топливные кассеты */}
            {[78, 90, 102, 114, 126].map((x) => (
              <line
                key={x}
                x1={x}
                y1="144"
                x2={x}
                y2="200"
                stroke={scram ? '#eb5757' : '#e0a332'}
                strokeWidth="2"
                opacity="0.55"
              />
            ))}
            {/* Подвижные стержни СУЗ */}
            {[84, 104, 124].map((x) => (
              <line
                key={x}
                x1={x}
                y1="86"
                x2={x}
                y2={rodDropY}
                stroke={scram ? 'var(--status-danger)' : 'var(--text-primary)'}
                strokeWidth="3"
                strokeLinecap="round"
                className="suz-rod"
              />
            ))}
            {/* Подпись и значение */}
            <text x="104" y="254" textAnchor="middle" className="svg-node-title">
              Реактор ВВЭР
            </text>
            <text
              x="104"
              y="272"
              textAnchor="middle"
              className={`svg-node-val ${scram ? 'danger' : ''}`}
            >
              {scram ? 'АЗ-1' : `${power.toFixed(1)} %`}
            </text>
          </g>

          {/* ==================== УЗЕЛ 2: КОМПЕНСАТОР ДАВЛЕНИЯ (КД) ==================== */}
          <g
            className={`svg-node ${selected === 'pzr' ? 'selected' : ''} ${pPrim > 16.6 || pPrim < 15 ? 'warn' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
            onClick={() => setSelected('pzr')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел Компенсатор давления"
            onKeyDown={handleNodeKey('pzr')}
          >
            <rect
              x="198"
              y="48"
              width="48"
              height="60"
              rx="18"
              fill="url(#vessel-metal)"
              className="node-shell"
              strokeWidth="1.8"
            />
            <rect
              x="202"
              y={pzrWaterY}
              width="40"
              height={pzrWaterH}
              rx="6"
              fill="url(#water-fill)"
            />
            <text x="256" y="70" className="svg-mini-label">
              КД
            </text>
            <text x="256" y="86" className="svg-node-val-sm">
              {pPrim.toFixed(2)} МПа
            </text>
          </g>

          {/* ==================== УЗЕЛ 3: ПАРОГЕНЕРАТОР (ПГ) ==================== */}
          <g
            className={`svg-node ${selected === 'sg' ? 'selected' : ''} ${sgLevel < 2.2 || sgLevel > 2.6 ? 'warn' : ''}`}
            onClick={() => setSelected('sg')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел Парогенератор"
            onKeyDown={handleNodeKey('sg')}
          >
            <rect
              x="294"
              y="118"
              width="116"
              height="82"
              rx="14"
              fill="url(#vessel-metal)"
              className="node-shell"
              strokeWidth="2"
            />
            {/* Динамический уровень воды */}
            <rect
              x="298"
              y={sgWaterY}
              width="108"
              height={sgWaterH}
              rx="8"
              fill="url(#water-fill)"
            />
            {/* Линия поверхности воды */}
            <line
              x1="300"
              y1={sgWaterY}
              x2="404"
              y2={sgWaterY}
              stroke="#4c8dff"
              strokeWidth="1.5"
            />
            {/* Теплообменный змеевик I контура */}
            <path
              d="M 304 142 L 386 142 C 394 142 394 158 386 158 L 318 158 C 310 158 310 174 318 174 L 382 174"
              fill="none"
              stroke="#e08632"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.88"
            />
            {/* Подложка подписи ПГ, чтобы трубы не пересекали текст */}
            <rect x="304" y="206" width="96" height="34" rx="4" fill="var(--bg-app)" opacity="0.92" />
            <text x="352" y="220" textAnchor="middle" className="svg-node-title">
              Парогенератор
            </text>
            <text x="352" y="235" textAnchor="middle" className="svg-node-val">
              {sgLevel.toFixed(2)} м
            </text>
          </g>

          {/* ==================== УЗЕЛ 4: ГЦН (НАСОС В ПЕТЛЕ I КОНТУРА) ==================== */}
          <g
            className={`svg-node ${selected === 'rcp' ? 'selected' : ''} ${activeRcp < 4 ? 'warn' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
            onClick={() => setSelected('rcp')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел ГЦН"
            onKeyDown={handleNodeKey('rcp')}
          >
            <circle
              cx="240"
              cy="252"
              r="24"
              fill="var(--bg-surface-2)"
              className="node-shell"
              strokeWidth="2"
            />
            {/* Вращающаяся крыльчатка ГЦН */}
            <g transform="translate(240, 252)">
              <g className={`impeller ${primaryFlowActive ? 'spinning' : ''}`}>
                <path
                  d="M 0 -14 C 5 -7 5 -3 0 0 C 7 -2 12 2 12 7 C 5 7 2 4 0 0 C -1 8 -7 12 -12 8 C -9 2 -5 1 0 0 C -8 -3 -11 -9 -6 -13 C -2 -10 -1 -6 0 0 Z"
                  fill={activeRcp === 4 ? 'var(--status-ok)' : activeRcp > 0 ? 'var(--status-warn)' : 'var(--status-danger)'}
                  opacity="0.85"
                />
                <circle cx="0" cy="0" r="3.5" fill="var(--bg-surface-1)" />
              </g>
            </g>
            <text x="240" y="294" textAnchor="middle" className="svg-node-title">
              ГЦН ({activeRcp}/4)
            </text>
            <text x="240" y="309" textAnchor="middle" className="svg-mini-label">
              {flowKgS} кг/с
            </text>
          </g>

          {/* ==================== УЗЕЛ 5: ПАРОВАЯ ТУРБИНА ==================== */}
          <g
            className={`svg-node ${selected === 'turbine' ? 'selected' : ''} ${!turbineOpen ? 'alert' : ''} ${isSecondaryDim ? 'mimic-dim' : ''}`}
            onClick={() => setSelected('turbine')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел Паровая турбина"
            onKeyDown={handleNodeKey('turbine')}
          >
            {/* Трапециевидный корпус цилиндров ВД/НД */}
            <polygon
              points="530,130 656,112 656,196 530,178"
              fill="url(#vessel-metal)"
              className="node-shell"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Ступени лопаток */}
            {[552, 574, 596, 618, 638].map((x, idx) => (
              <line
                key={x}
                x1={x}
                y1={134 - idx * 3}
                x2={x}
                y2={174 + idx * 3}
                stroke="var(--border-strong)"
                strokeWidth="2"
                className={turbineSpinning ? 'blade-shimmer' : ''}
              />
            ))}
            {/* Ротор в центре */}
            <circle cx="593" cy="154" r="14" fill="var(--bg-surface-1)" stroke="var(--border-strong)" strokeWidth="1.5" />
            <g transform="translate(593, 154)">
              <g className={`impeller ${turbineSpinning ? 'spinning-fast' : ''}`}>
                <line x1="-9" y1="0" x2="9" y2="0" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
                <line x1="0" y1="-9" x2="0" y2="9" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            </g>
            <text x="593" y="88" textAnchor="middle" className="svg-node-title">
              Турбина
            </text>
            <text x="593" y="104" textAnchor="middle" className="svg-node-val">
              {rpm} об/мин
            </text>
          </g>

          {/* ==================== УЗЕЛ 6: ТУРБОГЕНЕРАТОР ==================== */}
          <g
            className={`svg-node ${selected === 'generator' ? 'selected' : ''} ${!gridClosed ? 'alert' : ''} ${isSecondaryDim ? 'mimic-dim' : ''}`}
            onClick={() => setSelected('generator')}
            role="button"
            tabIndex={0}
            aria-label="Выбрать узел Генератор"
            onKeyDown={handleNodeKey('generator')}
          >
            <rect
              x="718"
              y="122"
              width="84"
              height="64"
              rx="10"
              fill="url(#vessel-metal)"
              className="node-shell"
              strokeWidth="2"
            />
            <circle
              cx="760"
              cy="154"
              r="20"
              fill="var(--bg-surface-1)"
              stroke={gridClosed ? 'var(--status-ok)' : 'var(--status-danger)'}
              strokeWidth="1.8"
            />
            <text
              x="760"
              y="160"
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize="16"
              fontWeight="700"
              fill={gridClosed ? 'var(--status-ok)' : 'var(--status-danger)'}
            >
              G
            </text>
            <text x="760" y="208" textAnchor="middle" className="svg-node-title">
              Генератор
            </text>
            <text
              x="760"
              y="225"
              textAnchor="middle"
              className={`svg-node-val ${!gridClosed ? 'danger' : ''}`}
            >
              {electric} МВт
            </text>
            <text x="760" y="241" textAnchor="middle" className="svg-mini-label">
              {freq} Гц
            </text>
          </g>
        </svg>
      </div>

      {/* Нижняя лента: инспектор выбранного узла + компактная линейка 4 крыльчаток ГЦН */}
      <div className="mimic-bottom-bar">
        <div className="mimic-detail-strip">
          <div className="mimic-detail-head">
            <span className="mimic-detail-code">{activeNode.code}</span>
            <strong>{activeNode.name}</strong>
            <span className="mimic-detail-desc">{activeNode.desc}</span>
          </div>
          <div className="mimic-detail-metrics">
            {inspectorMetrics.map(([k, v]) => (
              <div className="mimic-kv" key={k}>
                <span>{k}</span>
                <b className="mono">{v}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="rcp-inline-strip" role="group" aria-label="Статус ГЦН 1–4">
          {pumps.map((running, idx) => (
            <button
              type="button"
              key={idx}
              className={`rcp-pill ${running ? 'running' : 'stopped'} ${selected === 'rcp' ? 'focused' : ''}`}
              onClick={() => setSelected('rcp')}
            >
              <span className={`rcp-icon-spin ${running && flowOn ? 'spinning' : ''}`}>
                <UiIcon name="pump" size={16} />
              </span>
              <span className="rcp-pill-copy">
                <b>ГЦН-{idx + 1}</b>
                <small>{running ? 'В работе' : 'Откл.'}</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
