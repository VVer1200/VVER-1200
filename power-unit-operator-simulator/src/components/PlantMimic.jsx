// Назначение файла: Интерактивная технологическая мнемосхема ВВЭР-1200 в сине-голубом инженерном стиле с явными SVG-цветами и синхронизацией инспектора.
import React, { useState } from 'react';
import UiIcon from './UiIcon';

const NODES = {
  reactor: {
    id: 'reactor',
    code: 'I КОНТУР · ВВЭР-1200',
    name: 'Реакторная установка',
    desc: 'Активная зона, органы регулирования СУЗ и съём тепловой мощности',
    relatedPipes: ['hot', 'cold', 'pzr']
  },
  pzr: {
    id: 'pzr',
    code: 'I КОНТУР · КД',
    name: 'Компенсатор давления',
    desc: 'Стабилизация давления первого контура (ТЭНы и впрыск)',
    relatedPipes: ['hot', 'pzr']
  },
  sg: {
    id: 'sg',
    code: 'ТЕПЛООБМЕН · ПГВ-1000М',
    name: 'Парогенератор',
    desc: 'Передача тепла от первого контура ко второму и генерация пара',
    relatedPipes: ['hot', 'cold', 'steam', 'feed']
  },
  rcp: {
    id: 'rcp',
    code: 'I КОНТУР · ГЦН 1–4',
    name: 'Главные циркуляционные насосы',
    desc: 'Принудительная циркуляция теплоносителя через четыре петли I контура',
    relatedPipes: ['cold', 'hot']
  },
  turbine: {
    id: 'turbine',
    code: 'II КОНТУР · К-1200-6.8/50',
    name: 'Паровая турбина',
    desc: 'Преобразование энергии пара в механическое вращение вала',
    relatedPipes: ['steam', 'feed', 'shaft']
  },
  generator: {
    id: 'generator',
    code: 'ВЫДАЧА В СЕТЬ · ТЗВ-1200',
    name: 'Турбогенератор и сеть',
    desc: 'Генерация электрической мощности и синхронизация с энергосистемой',
    relatedPipes: ['shaft', 'grid']
  }
};

export default function PlantMimic({
  telemetry = {},
  selectedId,
  onSelectNode,
  layer: externalLayer,
  flowOn: externalFlowOn,
  embedded = false
}) {
  const [internalSelected, setInternalSelected] = useState('reactor');
  const [hovered, setHovered] = useState(null);
  const [internalFlowOn, setInternalFlowOn] = useState(true);
  const [internalLayer, setInternalLayer] = useState('all');

  const selected = selectedId && NODES[selectedId] ? selectedId : internalSelected;
  const layer = externalLayer !== undefined ? externalLayer : internalLayer;
  const flowOn = externalFlowOn !== undefined ? externalFlowOn : internalFlowOn;

  const handleSelect = (id) => {
    setInternalSelected(id);
    if (typeof onSelectNode === 'function') onSelectNode(id);
  };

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

  const rodPct = scram ? 0 : Math.max(0, Math.min(100, Number(telemetry.rodPosActual ?? power * 0.82)));
  const rodDropY = 82 + ((100 - rodPct) / 100) * 58;
  const coreHeatRatio = Math.max(0.12, Math.min(1, power / 110));

  const sgRatio = Math.max(0.15, Math.min(0.88, (sgLevel - 1.4) / 1.6));
  const sgWaterH = Math.round(sgRatio * 74);
  const sgWaterY = 198 - sgWaterH;

  const pzrRatio = Math.max(0.2, Math.min(0.85, (pzrLevel - 3) / 9));
  const pzrWaterH = Math.round(pzrRatio * 52);
  const pzrWaterY = 104 - pzrWaterH;

  const isPrimaryDim = layer === 'secondary';
  const isSecondaryDim = layer === 'primary';

  const focusId = hovered || selected;
  const activeNode = NODES[selected] || NODES.reactor;
  const focusPipes = (NODES[focusId] || NODES.reactor).relatedPipes;
  const pipeClass = (name) => (focusPipes.includes(name) ? 'pipe-related' : 'pipe-muted');

  const inspectorMetrics = {
    reactor: [
      ['Тепловая мощность', `${power.toFixed(1)} %`, `${powerMW.toFixed(0)} МВт`],
      ['Температура АЗ (вых / вх)', `${tOut.toFixed(1)} °C`, `вход ${tIn.toFixed(1)} °C · ΔT ${deltaT.toFixed(1)} °C`],
      ['Органы СУЗ / защита', scram ? 'СБРОС АЗ-1' : `${rodPct.toFixed(0)} %`, scram ? 'Стержни внизу' : 'Штатное положение']
    ],
    pzr: [
      ['Давление I контура', `${pPrim.toFixed(2)} МПа`, 'Норма 15.5–16.6 МПа'],
      ['Уровень в КД', `${pzrLevel.toFixed(2)} м`, 'Паровая подушка в норме'],
      ['Регулятор КД', telemetry.pzrControlMode || 'AUTO', 'ТЭНы и впрыск']
    ],
    sg: [
      ['Уровень воды в ПГ', `${sgLevel.toFixed(2)} м`, 'Норма 2.20–2.60 м'],
      ['Давление пара II к.', `${pSec.toFixed(2)} МПа`, 'Насыщенный пар'],
      ['Питание ПГ', telemetry.fwControlMode || 'AUTO', 'Питательный тракт']
    ],
    rcp: [
      ['Активные насосы', `${activeRcp} / 4`, activeRcp === 4 ? 'Все петли в работе' : 'Неполный состав'],
      ['Суммарный расход', `${flowKgS} кг/с`, 'I контур'],
      ['Перепад ΔT', `${deltaT.toFixed(1)} °C`, 'Охлаждение АЗ']
    ],
    turbine: [
      ['Частота вращения', `${rpm} об/мин`, 'Номинал 3000 об/мин'],
      ['Стопорные клапаны', turbineOpen ? 'Открыты' : 'Закрыты', 'Защита СК ТП'],
      ['Давление свежего пара', `${pSec.toFixed(2)} МПа`, 'Перед ЦВД']
    ],
    generator: [
      ['Электрическая мощность', `${electric} МВт`, 'Выдача в энергосистему'],
      ['Частота сети', `${freq} Гц`, 'Синхронизация 50.00 Гц'],
      ['Выключатель генератора', gridClosed ? 'Включён' : 'Отключён', gridClosed ? 'Связь с ЛЭП' : 'Холостой ход']
    ]
  }[selected] || [];

  const bindNode = (id) => ({
    onClick: () => handleSelect(id),
    onMouseEnter: () => setHovered(id),
    onMouseLeave: () => setHovered(null),
    role: 'button',
    tabIndex: 0,
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleSelect(id);
      }
    }
  });

  const svgGraphic = (
    <div className="mimic-svg-stage">
      <svg
        className="mimic-svg"
        viewBox="0 0 920 340"
        role="img"
        aria-label="Интерактивная технологическая мнемосхема энергоблока ВВЭР-1200"
      >
        <defs>
          <linearGradient id="mimic-core-heat" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={scram ? '#f04b5a' : '#258bff'} stopOpacity={scram ? 0.52 : 0.72} />
            <stop offset="100%" stopColor={scram ? '#f04b5a' : '#49dfdf'} stopOpacity={scram ? 0.18 : 0.35} />
          </linearGradient>
          <linearGradient id="mimic-water-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38c8ff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#258bff" stopOpacity="0.62" />
          </linearGradient>
          <linearGradient id="mimic-vessel-metal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0c1d34" />
            <stop offset="50%" stopColor="#173354" />
            <stop offset="100%" stopColor="#0c1d34" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="920" height="340" fill="#061021" />

        {/* Контур гермооболочки I контура */}
        <g className={isPrimaryDim ? 'mimic-dim' : ''}>
          <path
            d="M 24 318 L 24 88 C 24 34, 424 34, 424 88 L 424 318 Z"
            fill="none"
            stroke="#24476b"
            strokeWidth="1.3"
            strokeDasharray="6 5"
          />
          <text x="38" y="28" fill="#8eb2d4" className="svg-zone-label">
            ГЕРМООБОЛОЧКА · I КОНТУР
          </text>
        </g>

        {/* Зона машинного зала */}
        <g className={isSecondaryDim ? 'mimic-dim' : ''}>
          <rect
            x="442"
            y="46"
            width="454"
            height="272"
            rx="6"
            fill="none"
            stroke="#1e3c5c"
            strokeWidth="1.3"
            strokeDasharray="6 5"
          />
          <text x="456" y="28" fill="#8eb2d4" className="svg-zone-label">
            МАШИННЫЙ ЗАЛ · II КОНТУР И СЕТЬ
          </text>
        </g>

        {/* ТРУБОПРОВОДЫ I КОНТУРА (явный fill="none" на каждом path!) */}
        <g className={isPrimaryDim ? 'mimic-dim' : ''}>
          <g className={pipeClass('hot')}>
            <path d="M 152 142 L 294 142" fill="none" stroke="#38c8ff" className="pipe-base pipe-hot" />
            <path
              d="M 152 142 L 294 142"
              fill="none"
              stroke="#9ae9ff"
              className={`pipe-flow pipe-flow-hot ${primaryFlowActive ? 'running' : ''}`}
            />
            <text x="186" y="130" textAnchor="middle" fill="#38c8ff" className="svg-pipe-caption">
              {tOut.toFixed(1)} °C
            </text>
          </g>

          <g className={pipeClass('pzr')}>
            <path d="M 222 142 L 222 108" fill="none" stroke="#38c8ff" className="pipe-base pipe-hot" />
          </g>

          <g className={pipeClass('cold')}>
            <path
              d="M 332 200 L 332 252 L 266 252 M 214 252 L 152 252 L 152 204"
              fill="none"
              stroke="#258bff"
              className="pipe-base pipe-cold"
            />
            <path
              d="M 332 200 L 332 252 L 152 252 L 152 204"
              fill="none"
              stroke="#7bc2ff"
              className={`pipe-flow pipe-flow-cold ${primaryFlowActive ? 'running' : ''}`}
            />
            <text x="186" y="240" textAnchor="middle" fill="#68b0ff" className="svg-pipe-caption">
              {tIn.toFixed(1)} °C
            </text>
          </g>
        </g>

        {/* ТРУБОПРОВОДЫ II КОНТУРА */}
        <g className={isSecondaryDim ? 'mimic-dim' : ''}>
          <g className={pipeClass('steam')}>
            <path
              d="M 358 118 L 358 92 L 542 92 L 542 128"
              fill="none"
              stroke="#49dfdf"
              className="pipe-base pipe-steam"
            />
            <path
              d="M 358 118 L 358 92 L 542 92 L 542 128"
              fill="none"
              stroke="#c4ffff"
              className={`pipe-flow pipe-flow-steam ${secondaryFlowActive ? 'running' : ''}`}
            />
            <text x="456" y="79" textAnchor="middle" fill="#49dfdf" className="svg-pipe-caption">
              Пар {pSec.toFixed(2)} МПа
            </text>
            <g transform="translate(486, 92)">
              <polygon points="-10,-7 0,0 -10,7" fill={turbineOpen ? '#22c58b' : '#f04b5a'} />
              <polygon points="10,-7 0,0 10,7" fill={turbineOpen ? '#22c58b' : '#f04b5a'} />
              <text x="0" y="21" textAnchor="middle" fill="#a4bdd6" className="svg-mini-label">
                СК ТП
              </text>
            </g>
          </g>

          <g className={pipeClass('feed')}>
            <path
              d="M 594 186 L 594 252 L 386 252 L 386 200"
              fill="none"
              stroke="#258bff"
              className="pipe-base pipe-cold"
            />
            <path
              d="M 594 186 L 594 252 L 386 252 L 386 200"
              fill="none"
              stroke="#7bc2ff"
              className={`pipe-flow pipe-flow-cold ${secondaryFlowActive ? 'running' : ''}`}
            />
            <g transform="translate(544, 234)">
              <rect
                x="0"
                y="0"
                width="104"
                height="34"
                rx="5"
                fill="#0b1b30"
                stroke="#29547e"
                strokeWidth="1.4"
              />
              <path
                d="M 14 12 Q 26 6 38 12 T 62 12 T 88 12 M 14 22 Q 26 16 38 22 T 62 22 T 88 22"
                fill="none"
                stroke="#38c8ff"
                strokeWidth="1.4"
                opacity="0.82"
              />
              <text x="52" y="50" textAnchor="middle" fill="#a4bdd6" className="svg-mini-label">
                Конденсатор · Питательная вода
              </text>
            </g>
          </g>

          <g className={pipeClass('shaft')}>
            <line
              x1="656"
              y1="154"
              x2="718"
              y2="154"
              stroke="#2c5985"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <line
              x1="656"
              y1="154"
              x2="718"
              y2="154"
              stroke="#49dfdf"
              className={`shaft-spin ${turbineSpinning ? 'running' : ''}`}
            />
          </g>

          <g className={pipeClass('grid')}>
            <line
              x1="802"
              y1="154"
              x2="878"
              y2="154"
              stroke={gridClosed ? '#22c58b' : '#f04b5a'}
              strokeWidth="2.6"
            />
            <g transform="translate(838, 154)">
              <rect
                x="-12"
                y="-12"
                width="24"
                height="24"
                rx="4"
                fill="#0b1b30"
                stroke={gridClosed ? '#22c58b' : '#f04b5a'}
                strokeWidth="1.8"
              />
              {gridClosed ? (
                <line x1="-6" y1="0" x2="6" y2="0" stroke="#22c58b" strokeWidth="2.2" />
              ) : (
                <line x1="-5" y1="5" x2="5" y2="-5" stroke="#f04b5a" strokeWidth="2.2" />
              )}
              <text x="0" y="27" textAnchor="middle" fill="#a4bdd6" className="svg-mini-label">
                {gridClosed ? 'В сети' : 'Откл.'}
              </text>
            </g>
            <g transform="translate(876, 134)" stroke="#8eb2d4" strokeWidth="1.5" fill="none">
              <path d="M 4 40 L 8 4 L 12 40 M 2 14 L 14 14 M 0 24 L 16 24" fill="none" />
            </g>
          </g>
        </g>

        {/* УЗЕЛ 1: РЕАКТОР */}
        <g
          className={`svg-node ${selected === 'reactor' ? 'selected' : ''} ${scram ? 'alert' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
          aria-label="Выбрать узел Реактор"
          {...bindNode('reactor')}
        >
          <line x1="88" y1="54" x2="88" y2="82" stroke="#4c7aa6" strokeWidth="2.5" />
          <line x1="104" y1="48" x2="104" y2="82" stroke="#4c7aa6" strokeWidth="2.5" />
          <line x1="120" y1="54" x2="120" y2="82" stroke="#4c7aa6" strokeWidth="2.5" />
          <path
            d="M 56 106 C 56 76, 152 76, 152 106 L 152 214 C 152 234, 56 234, 56 214 Z"
            fill="url(#mimic-vessel-metal)"
            stroke="#366696"
            className="node-shell"
            strokeWidth="2"
          />
          <rect
            x="70"
            y="138"
            width="68"
            height="68"
            rx="4"
            fill="url(#mimic-core-heat)"
            stroke={scram ? '#f04b5a' : '#38c8ff'}
            strokeWidth="1.3"
            opacity={0.42 + coreHeatRatio * 0.58}
          />
          {[78, 90, 102, 114, 126].map((x) => (
            <line
              key={x}
              x1={x}
              y1="144"
              x2={x}
              y2="200"
              stroke={scram ? '#f04b5a' : '#7ae3ff'}
              strokeWidth="2"
              opacity="0.72"
            />
          ))}
          {[84, 104, 124].map((x) => (
            <line
              key={x}
              x1={x}
              y1="86"
              x2={x}
              y2={rodDropY}
              stroke={scram ? '#f04b5a' : '#e8f3ff'}
              strokeWidth="3"
              strokeLinecap="round"
              className="suz-rod"
            />
          ))}
          <text x="104" y="256" textAnchor="middle" fill="#e8f3ff" className="svg-node-title">
            Реактор ВВЭР
          </text>
          <text
            x="104"
            y="275"
            textAnchor="middle"
            fill={scram ? '#f04b5a' : '#38c8ff'}
            className={`svg-node-val ${scram ? 'danger' : ''}`}
          >
            {scram ? 'АЗ-1' : `${power.toFixed(1)} %`}
          </text>
        </g>

        {/* УЗЕЛ 2: КД */}
        <g
          className={`svg-node ${selected === 'pzr' ? 'selected' : ''} ${pPrim > 16.6 || pPrim < 15 ? 'warn' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
          aria-label="Выбрать узел Компенсатор давления"
          {...bindNode('pzr')}
        >
          <rect
            x="198"
            y="48"
            width="48"
            height="60"
            rx="18"
            fill="url(#mimic-vessel-metal)"
            stroke="#366696"
            className="node-shell"
            strokeWidth="1.8"
          />
          <rect x="202" y={pzrWaterY} width="40" height={pzrWaterH} rx="6" fill="url(#mimic-water-fill)" />
          <text x="256" y="70" fill="#a4bdd6" className="svg-mini-label">
            КД
          </text>
          <text x="256" y="88" fill="#38c8ff" className="svg-node-val-sm">
            {pPrim.toFixed(2)} МПа
          </text>
        </g>

        {/* УЗЕЛ 3: ПАРОГЕНЕРАТОР */}
        <g
          className={`svg-node ${selected === 'sg' ? 'selected' : ''} ${sgLevel < 2.2 || sgLevel > 2.6 ? 'warn' : ''}`}
          aria-label="Выбрать узел Парогенератор"
          {...bindNode('sg')}
        >
          <rect
            x="294"
            y="118"
            width="116"
            height="82"
            rx="14"
            fill="url(#mimic-vessel-metal)"
            stroke="#366696"
            className="node-shell"
            strokeWidth="2"
          />
          <rect x="298" y={sgWaterY} width="108" height={sgWaterH} rx="8" fill="url(#mimic-water-fill)" />
          <line x1="300" y1={sgWaterY} x2="404" y2={sgWaterY} stroke="#49dfdf" strokeWidth="1.6" />
          <path
            d="M 304 142 L 386 142 C 394 142 394 158 386 158 L 318 158 C 310 158 310 174 318 174 L 382 174"
            fill="none"
            stroke="#38c8ff"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <rect x="298" y="206" width="108" height="38" rx="5" fill="#061021" opacity="0.95" />
          <text x="352" y="221" textAnchor="middle" fill="#e8f3ff" className="svg-node-title">
            Парогенератор
          </text>
          <text x="352" y="238" textAnchor="middle" fill="#38c8ff" className="svg-node-val">
            {sgLevel.toFixed(2)} м
          </text>
        </g>

        {/* УЗЕЛ 4: ГЦН */}
        <g
          className={`svg-node ${selected === 'rcp' ? 'selected' : ''} ${activeRcp < 4 ? 'warn' : ''} ${isPrimaryDim ? 'mimic-dim' : ''}`}
          aria-label="Выбрать узел ГЦН"
          {...bindNode('rcp')}
        >
          <circle
            cx="240"
            cy="252"
            r="24"
            fill="#0b1b30"
            stroke="#366696"
            className="node-shell"
            strokeWidth="2"
          />
          <g transform="translate(240, 252)">
            <g className={`impeller ${primaryFlowActive ? 'spinning' : ''}`}>
              <path
                d="M 0 -14 C 5 -7 5 -3 0 0 C 7 -2 12 2 12 7 C 5 7 2 4 0 0 C -1 8 -7 12 -12 8 C -9 2 -5 1 0 0 C -8 -3 -11 -9 -6 -13 C -2 -10 -1 -6 0 0 Z"
                fill={activeRcp === 4 ? '#22c58b' : activeRcp > 0 ? '#eab308' : '#f04b5a'}
                opacity="0.9"
              />
              <circle cx="0" cy="0" r="3.5" fill="#0b1b30" />
            </g>
          </g>
          <text x="240" y="294" textAnchor="middle" fill="#e8f3ff" className="svg-node-title">
            ГЦН ({activeRcp}/4)
          </text>
          <text x="240" y="311" textAnchor="middle" fill="#a4bdd6" className="svg-mini-label">
            {flowKgS} кг/с
          </text>
        </g>

        {/* УЗЕЛ 5: ТУРБИНА */}
        <g
          className={`svg-node ${selected === 'turbine' ? 'selected' : ''} ${!turbineOpen ? 'alert' : ''} ${isSecondaryDim ? 'mimic-dim' : ''}`}
          aria-label="Выбрать узел Паровая турбина"
          {...bindNode('turbine')}
        >
          <polygon
            points="530,130 656,112 656,196 530,178"
            fill="url(#mimic-vessel-metal)"
            stroke="#366696"
            className="node-shell"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {[552, 574, 596, 618, 638].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1={134 - idx * 3}
              x2={x}
              y2={174 + idx * 3}
              stroke="#3b6b9c"
              strokeWidth="2"
            />
          ))}
          <circle cx="593" cy="154" r="14" fill="#061021" stroke="#3b6b9c" strokeWidth="1.5" />
          <g transform="translate(593, 154)">
            <g className={`impeller ${turbineSpinning ? 'spinning-fast' : ''}`}>
              <line x1="-9" y1="0" x2="9" y2="0" stroke="#38c8ff" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="0" y1="-9" x2="0" y2="9" stroke="#38c8ff" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          </g>
          <text x="593" y="88" textAnchor="middle" fill="#e8f3ff" className="svg-node-title">
            Турбина
          </text>
          <text x="593" y="106" textAnchor="middle" fill="#38c8ff" className="svg-node-val">
            {rpm} об/мин
          </text>
        </g>

        {/* УЗЕЛ 6: ГЕНЕРАТОР */}
        <g
          className={`svg-node ${selected === 'generator' ? 'selected' : ''} ${!gridClosed ? 'alert' : ''} ${isSecondaryDim ? 'mimic-dim' : ''}`}
          aria-label="Выбрать узел Генератор"
          {...bindNode('generator')}
        >
          <rect
            x="718"
            y="122"
            width="84"
            height="64"
            rx="10"
            fill="url(#mimic-vessel-metal)"
            stroke="#366696"
            className="node-shell"
            strokeWidth="2"
          />
          <circle
            cx="760"
            cy="154"
            r="20"
            fill="#061021"
            stroke={gridClosed ? '#22c58b' : '#f04b5a'}
            strokeWidth="1.8"
          />
          <text
            x="760"
            y="160"
            textAnchor="middle"
            fontFamily="var(--font-mono)"
            fontSize="16"
            fontWeight="700"
            fill={gridClosed ? '#22c58b' : '#f04b5a'}
          >
            G
          </text>
          <text x="760" y="210" textAnchor="middle" fill="#e8f3ff" className="svg-node-title">
            Генератор
          </text>
          <text
            x="760"
            y="228"
            textAnchor="middle"
            fill={gridClosed ? '#38c8ff' : '#f04b5a'}
            className={`svg-node-val ${!gridClosed ? 'danger' : ''}`}
          >
            {electric} МВт
          </text>
          <text x="760" y="245" textAnchor="middle" fill="#a4bdd6" className="svg-mini-label">
            {freq} Гц
          </text>
        </g>
      </svg>
    </div>
  );

  // Встроенный режим внутри центральной сцены главной страницы:
  // управление и легенда — в единой верхней панели, инспектор — в существующей правой панели главной страницы!
  if (embedded) {
    return (
      <div className="mimic-embedded-wrap">
        {svgGraphic}
        <div className="twin-viewport-hint">
          <span className="mimic-legend">
            <span className="mimic-legend-item">
              <i className="leg-dot hot" /> Горячая нитка
            </span>
            <span className="mimic-legend-item">
              <i className="leg-dot cold" /> Холодная / питательная
            </span>
            <span className="mimic-legend-item">
              <i className="leg-dot steam" /> Пар II контура
            </span>
          </span>
          <span className="twin-viewport-active">{activeNode.name}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mimic-studio">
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
              onClick={() => setInternalLayer(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mimic-toolbar-right">
          <span className="mimic-legend">
            <span className="mimic-legend-item">
              <i className="leg-dot hot" /> Горячая
            </span>
            <span className="mimic-legend-item">
              <i className="leg-dot cold" /> Холодная
            </span>
            <span className="mimic-legend-item">
              <i className="leg-dot steam" /> Пар
            </span>
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setInternalFlowOn((v) => !v)}
            aria-pressed={flowOn}
          >
            <UiIcon name={flowOn ? 'pause' : 'play'} size={13} />
            {flowOn ? 'Пауза' : 'Анимация'}
          </button>
        </div>
      </div>

      <div className="mimic-workspace">
        {svgGraphic}

        <aside className="mimic-inspector-rail" aria-label="Параметры выбранного узла">
          <div className="mimic-inspector-head">
            <span className="mimic-inspector-kicker">{activeNode.code}</span>
            <h3 className="mimic-inspector-title">{activeNode.name}</h3>
            <p className="mimic-inspector-desc">{activeNode.desc}</p>
          </div>

          <div className="mimic-metric-list">
            {inspectorMetrics.map(([label, primary, sub]) => (
              <div className="mimic-metric-row" key={label}>
                <span className="mimic-metric-label">{label}</span>
                <strong className="mono">{primary}</strong>
                <small>{sub}</small>
              </div>
            ))}
          </div>

          <div className="mimic-rcp-section">
            <div className="mimic-rcp-head">
              <span>Насосы I контура</span>
              <strong className="mono">{activeRcp} / 4</strong>
            </div>
            <div className="mimic-rcp-mini">
              {pumps.map((running, idx) => (
                <button
                  type="button"
                  key={idx}
                  className={`rcp-pill ${running ? 'running' : 'stopped'} ${selected === 'rcp' ? 'focused' : ''}`}
                  onClick={() => handleSelect('rcp')}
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
        </aside>
      </div>
    </div>
  );
}
