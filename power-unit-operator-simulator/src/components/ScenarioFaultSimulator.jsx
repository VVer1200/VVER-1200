// Назначение файла: Крупноплановый пошаговый SVG-симулятор развития отказа узла (0..90 с, эксклюзивно для Сценариев).
import React, { useEffect, useState } from 'react';
import UiIcon from './UiIcon';

export default function ScenarioFaultSimulator({ scenarioId = 'rcp' }) {
  const [sec, setSec] = useState(35);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setSec(35);
    setPlaying(false);
  }, [scenarioId]);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setSec((prev) => {
        if (prev >= 90) {
          setPlaying(false);
          return 90;
        }
        return prev + 3;
      });
    }, 120);
    return () => clearInterval(id);
  }, [playing]);

  // Нормированный прогресс развития переходного процесса (0..1 после t=10с)
  const prog = Math.max(0, Math.min(1, (sec - 10) / 70));

  const renderRcpUnit = () => {
    const flowPct = Math.round(100 - prog * 26);
    const rpmPct = Math.round(100 - prog * 88);
    const deltaT = (30.7 + prog * 6.8).toFixed(1);
    const spinning = sec < 45;
    return {
      metrics: [
        ['Обороты ГЦН-2', `${rpmPct} %`],
        ['Расход I контура', `${flowPct} %`],
        ['Перепад ΔT АЗ', `${deltaT} °C`]
      ],
      svg: (
        <svg className="fault-sim-svg" viewBox="0 0 460 176" role="img" aria-label="Срез насосного агрегата ГЦН-2">
          <rect x="0" y="0" width="460" height="176" fill="var(--bg-blueprint)" />
          {/* Входной и напорный патрубки */}
          <path d="M 30 92 L 154 92" className="pipe-base pipe-cold" />
          <path d="M 226 92 L 430 92" className="pipe-base pipe-hot" />
          <path d="M 30 92 L 154 92" className={`pipe-flow pipe-flow-cold ${spinning ? 'running' : ''}`} />
          <path d="M 226 92 L 430 92" className={`pipe-flow pipe-flow-hot ${spinning ? 'running' : ''}`} />

          {/* Корпус улитки ГЦН */}
          <circle
            cx="190"
            cy="92"
            r="48"
            fill="var(--bg-surface-2)"
            stroke={prog > 0.3 ? 'var(--status-danger)' : 'var(--accent)'}
            strokeWidth="2.2"
          />
          <circle cx="190" cy="92" r="34" fill="var(--bg-blueprint)" stroke="var(--rule-default)" strokeWidth="1.2" />
          <g transform="translate(190, 92)">
            <g className={`impeller ${spinning ? 'spinning' : ''}`}>
              {[0, 60, 120, 180, 240, 300].map((deg) => (
                <path
                  key={deg}
                  d="M 0 0 Q 10 -12 4 -26"
                  fill="none"
                  stroke={prog > 0.3 ? 'var(--status-danger)' : 'var(--status-ok)'}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="6" fill="var(--bg-surface-2)" stroke="var(--border-strong)" strokeWidth="1.5" />
            </g>
          </g>

          {/* Шкала выбега ротора справа */}
          <rect x="286" y="34" width="144" height="106" rx="6" fill="var(--bg-surface-1)" stroke="var(--rule-subtle)" />
          <text x="300" y="54" className="svg-zone-label">ДИАГНОСТИКА ПЕТЛИ №2</text>
          <text x="300" y="78" className="svg-mini-label">Частота вращения</text>
          <rect x="300" y="85" width="116" height="7" rx="3" fill="var(--bg-surface-3)" />
          <rect
            x="300"
            y="85"
            width={Math.max(4, (116 * rpmPct) / 100)}
            height="7"
            rx="3"
            fill={rpmPct < 45 ? 'var(--status-danger)' : 'var(--status-ok)'}
          />
          <text x="300" y="112" className="svg-mini-label">Суммарный расход</text>
          <rect x="300" y="119" width="116" height="7" rx="3" fill="var(--bg-surface-3)" />
          <rect
            x="300"
            y="119"
            width={(116 * flowPct) / 100}
            height="7"
            rx="3"
            fill={flowPct < 82 ? 'var(--status-warn)' : 'var(--accent)'}
          />
          <text x="190" y="158" textAnchor="middle" className="svg-mini-label">
            {prog > 0.35 ? 'ГЦН-2: выбег / останов' : 'ГЦН-2: номинальное вращение'}
          </text>
        </svg>
      )
    };
  };

  const renderPzrUnit = () => {
    const pMpa = (16.2 + prog * 1.45).toFixed(2);
    const levelM = (8.52 + prog * 1.6).toFixed(2);
    const heaterPct = prog > 0.05 ? 100 : 22;
    const waterH = 44 + prog * 36;
    const needleAngle = -55 + prog * 115;
    return {
      metrics: [
        ['Давление I контура', `${pMpa} МПа`],
        ['Уровень в КД', `${levelM} м`],
        ['Мощность ТЭН КД', `${heaterPct} %`]
      ],
      svg: (
        <svg className="fault-sim-svg" viewBox="0 0 460 176" role="img" aria-label="Разрез компенсатора давления КД">
          <rect x="0" y="0" width="460" height="176" fill="var(--bg-blueprint)" />
          {/* Корпус КД */}
          <rect
            x="92"
            y="18"
            width="92"
            height="136"
            rx="32"
            fill="var(--bg-surface-2)"
            stroke={prog > 0.45 ? 'var(--status-danger)' : 'var(--accent)'}
            strokeWidth="2.2"
          />
          {/* Водяной объём */}
          <rect
            x="98"
            y={148 - waterH}
            width="80"
            height={waterH}
            rx="14"
            fill="rgba(88, 166, 255, 0.34)"
          />
          {/* Блоки ТЭН внизу */}
          {[112, 128, 144, 160].map((x) => (
            <line
              key={x}
              x1={x}
              y1="142"
              x2={x}
              y2="122"
              stroke={prog > 0.05 ? 'var(--status-danger)' : 'var(--reactor-amber)'}
              strokeWidth="4"
              strokeLinecap="round"
            />
          ))}
          {/* Манометр давления справа */}
          <g transform="translate(324, 96)">
            <path d="M -52 14 A 54 54 0 1 1 52 14" fill="none" stroke="var(--bg-surface-3)" strokeWidth="9" strokeLinecap="round" />
            <path d="M 18 -36 A 54 54 0 0 1 52 14" fill="none" stroke="var(--status-danger)" strokeWidth="9" strokeLinecap="round" opacity="0.7" />
            <g transform={`rotate(${needleAngle})`}>
              <line x1="0" y1="6" x2="0" y2="-40" stroke="var(--text-primary)" strokeWidth="2.4" strokeLinecap="round" />
            </g>
            <circle cx="0" cy="0" r="5" fill="var(--accent)" />
            <text x="0" y="34" textAnchor="middle" className="svg-node-val">{pMpa} МПа</text>
            <text x="0" y="49" textAnchor="middle" className="svg-mini-label">Уставка ПЗ/АЗ: 17.6 МПа</text>
          </g>
          <text x="138" y="168" textAnchor="middle" className="svg-mini-label">
            ТЭН КД: {heaterPct}%
          </text>
        </svg>
      )
    };
  };

  const renderSgUnit = () => {
    const levelM = (2.4 - prog * 0.72).toFixed(2);
    const fwFlow = Math.round(100 - prog * 62);
    const pSec = (7.0 + prog * 0.45).toFixed(2);
    const waterH = Math.max(16, 62 - prog * 40);
    return {
      metrics: [
        ['Уровень воды ПГ', `${levelM} м`],
        ['Питательная вода', `${fwFlow} %`],
        ['Давление пара II к.', `${pSec} МПа`]
      ],
      svg: (
        <svg className="fault-sim-svg" viewBox="0 0 460 176" role="img" aria-label="Разрез парогенератора ПГВ-1000М">
          <rect x="0" y="0" width="460" height="176" fill="var(--bg-blueprint)" />
          {/* Корпус горизонтального ПГ */}
          <rect
            x="56"
            y="36"
            width="244"
            height="104"
            rx="28"
            fill="var(--bg-surface-2)"
            stroke={prog > 0.5 ? 'var(--status-danger)' : prog > 0.2 ? 'var(--status-warn)' : 'var(--accent)'}
            strokeWidth="2.2"
          />
          {/* Падающий уровень воды */}
          <rect
            x="62"
            y={134 - waterH}
            width="232"
            height={waterH}
            rx="16"
            fill={prog > 0.5 ? 'rgba(232, 168, 56, 0.32)' : 'rgba(88, 166, 255, 0.34)'}
          />
          {/* Отметка аварийного уровня 1.8 м */}
          <line x1="66" y1="112" x2="290" y2="112" stroke="var(--status-danger)" strokeWidth="1.2" strokeDasharray="4 4" />
          {/* Трубный пучок I контура */}
          <path
            d="M 88 76 L 266 76 C 276 76 276 92 266 92 L 96 92 C 86 92 86 108 96 108 L 266 108"
            fill="none"
            stroke="var(--pipe-hot-color)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Шкала уровня справа */}
          <rect x="330" y="36" width="96" height="104" rx="6" fill="var(--bg-surface-1)" stroke="var(--rule-subtle)" />
          <text x="378" y="56" textAnchor="middle" className="svg-zone-label">УРОВЕНЬ ПГ</text>
          <text x="378" y="88" textAnchor="middle" className={`svg-node-val ${prog > 0.5 ? 'danger' : ''}`}>
            {levelM} м
          </text>
          <text x="378" y="108" textAnchor="middle" className="svg-mini-label">Норма: 2.2–2.6 м</text>
          <text x="378" y="124" textAnchor="middle" className="svg-mini-label">АЗ: &lt; 1.80 м</text>
        </svg>
      )
    };
  };

  const renderGridUnit = () => {
    const tripped = sec >= 15;
    const mw = tripped ? 0 : 1190;
    const rpm = tripped ? Math.round(3000 + Math.sin(prog * Math.PI) * 190) : 3000;
    const bruK = tripped ? 'ОТКРЫТ' : 'ЗАКРЫТ';
    return {
      metrics: [
        ['Выдача в сеть', `${mw} МВт`],
        ['Обороты турбины', `${rpm} об/мин`],
        ['Сброс пара БРУ-К', bruK]
      ],
      svg: (
        <svg className="fault-sim-svg" viewBox="0 0 460 176" role="img" aria-label="Схема турбогенератора и выключателя сети">
          <rect x="0" y="0" width="460" height="176" fill="var(--bg-blueprint)" />
          {/* Генератор */}
          <rect
            x="44"
            y="48"
            width="92"
            height="72"
            rx="10"
            fill="var(--bg-surface-2)"
            stroke={tripped ? 'var(--status-danger)' : 'var(--status-ok)'}
            strokeWidth="2.2"
          />
          <circle cx="90" cy="84" r="22" fill="var(--bg-app)" stroke={tripped ? 'var(--status-danger)' : 'var(--status-ok)'} strokeWidth="2" />
          <text x="90" y="90" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="18" fontWeight="700" fill={tripped ? 'var(--status-danger)' : 'var(--status-ok)'}>
            G
          </text>
          {/* Шина и силовой выключатель */}
          <line x1="136" y1="84" x2="212" y2="84" stroke={tripped ? 'var(--status-danger)' : 'var(--status-ok)'} strokeWidth="3" />
          <line x1="258" y1="84" x2="324" y2="84" stroke={tripped ? 'var(--border-strong)' : 'var(--status-ok)'} strokeWidth="3" />
          <rect x="212" y="64" width="46" height="40" rx="5" fill="var(--bg-surface-1)" stroke={tripped ? 'var(--status-danger)' : 'var(--status-ok)'} strokeWidth="2" />
          {tripped ? (
            <line x1="224" y1="94" x2="246" y2="74" stroke="var(--status-danger)" strokeWidth="3" />
          ) : (
            <line x1="222" y1="84" x2="248" y2="84" stroke="var(--status-ok)" strokeWidth="3" />
          )}
          <text x="235" y="122" textAnchor="middle" className="svg-mini-label">
            {tripped ? 'Выключатель РАЗМКН.' : 'Выключатель ВКЛ'}
          </text>
          {/* Синхроноскоп справа */}
          <g transform="translate(382, 84)">
            <circle cx="0" cy="0" r="38" fill="var(--bg-surface-1)" stroke="var(--border-default)" strokeWidth="1.6" />
            <circle cx="0" cy="-30" r="3" fill="var(--status-ok)" />
            <g transform={`rotate(${tripped ? (sec * 9) % 360 : 0})`}>
              <line x1="0" y1="8" x2="0" y2="-28" stroke={tripped ? 'var(--status-warn)' : 'var(--status-ok)'} strokeWidth="2.4" strokeLinecap="round" />
            </g>
            <circle cx="0" cy="0" r="4" fill="var(--text-primary)" />
            <text x="0" y="54" textAnchor="middle" className="svg-mini-label">
              {tripped ? 'Рассинхронизация' : 'Синхронизм 50 Гц'}
            </text>
          </g>
        </svg>
      )
    };
  };

  const view =
    scenarioId === 'pressure'
      ? renderPzrUnit()
      : scenarioId === 'sg'
        ? renderSgUnit()
        : scenarioId === 'grid'
          ? renderGridUnit()
          : renderRcpUnit();

  return (
    <div className="fault-sim-box">
      <div className="fault-sim-head">
        <span className="svg-zone-label">МОДЕЛИРОВАНИЕ ДИНАМИКИ УЗЛА</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="mono" style={{ fontSize: '12px', color: 'var(--accent)' }}>
            t = +{sec} с
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (sec >= 90) setSec(0);
              setPlaying((p) => !p);
            }}
          >
            <UiIcon name={playing ? 'pause' : 'play'} size={13} />
            {playing ? 'Пауза' : 'Динамика'}
          </button>
        </div>
      </div>

      <div className="mimic-canvas-wrap">{view.svg}</div>

      <div className="fault-sim-slider-row">
        <span className="mono">0 с</span>
        <input
          type="range"
          min="0"
          max="90"
          step="1"
          value={sec}
          onChange={(e) => {
            setPlaying(false);
            setSec(Number(e.target.value));
          }}
          aria-label="Время развития переходного процесса в секундах"
          className="fault-slider"
        />
        <span className="mono">90 с</span>
      </div>

      <div className="fault-sim-metrics">
        {view.metrics.map(([label, val]) => (
          <div className="mimic-kv" key={label}>
            <span>{label}</span>
            <b className="mono">{val}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
