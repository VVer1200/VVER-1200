// Назначение файла: Инженерная симуляция развития отказов (0..90 с) с чистым изображением оборудования без наложенных плашек.
import React, { useEffect, useState } from 'react';
import UiIcon from './UiIcon';

export const SCENARIO_MEDIA = {
  rcp: {
    image: '/assets/twin/scenario-rcp-3d.jpg',
    unitName: 'Главный циркуляционный насос ГЦН-1391',
    systemCode: 'Первый контур · Петля №2',
    markers: [
      { id: 'motor', label: 'Электродвигатель' },
      { id: 'flywheel', label: 'Маховик выбега' },
      { id: 'volute', label: 'Улитка и рабочее колесо' }
    ]
  },
  pressure: {
    image: '/assets/twin/scenario-pzr-3d.jpg',
    unitName: 'Компенсатор давления (КД)',
    systemCode: 'Первый контур · Стабилизация давления',
    markers: [
      { id: 'spray', label: 'Коллектор впрыска' },
      { id: 'level', label: 'Граница пар / вода' },
      { id: 'heaters', label: 'Блоки электронагревателей ТЭН' }
    ]
  },
  sg: {
    image: '/assets/twin/scenario-sg-3d.jpg',
    unitName: 'Горизонтальный парогенератор ПГВ-1000М',
    systemCode: 'Второй контур · Теплообмен',
    markers: [
      { id: 'steam', label: 'Паровой коллектор' },
      { id: 'tubes', label: 'Трубный пучок I к.' },
      { id: 'level', label: 'Уровень питательной воды' }
    ]
  },
  grid: {
    image: '/assets/twin/scenario-turbogen-3d.jpg',
    unitName: 'Турбогенератор К-1200 и ОРУ',
    systemCode: 'Машинный зал · Выдача в сеть',
    markers: [
      { id: 'hp', label: 'ЦВД / ЦНД турбины' },
      { id: 'gen', label: 'Статор генератора' },
      { id: 'trafo', label: 'Блочный трансформатор и сеть' }
    ]
  }
};

function computeDynamics(scenarioId, sec) {
  const k = Math.max(0, Math.min(1, (sec - 15) / 55));
  const phase =
    sec < 15
      ? { code: 'Номинальный режим', state: 'ok', text: 'Стационарный режим 100% Nном до ввода возмущения.' }
      : sec < 45
        ? { code: 'Развитие отклонения', state: 'warning', text: 'Активная фаза переходного процесса после отказа.' }
        : { code: 'Предельная фаза', state: 'danger', text: 'Требуется стабилизация оператором БЩУ.' };

  if (scenarioId === 'rcp') {
    const flow = Math.round(17600 - 4400 * k);
    const power = (100 - 33 * k).toFixed(1);
    const rpm = Math.round(1000 - 820 * k);
    return {
      phase,
      headline: `${rpm} об/мин`,
      metrics: [
        ['Расход I контура', `${flow} кг/с`, k > 0.3 ? 'warning' : 'ok'],
        ['Мощность реактора', `${power} %`, k > 0.5 ? 'warning' : 'ok'],
        ['Обороты ГЦН-2', `${rpm} об/мин`, k > 0.15 ? 'danger' : 'ok']
      ],
      pinValues: {
        motor: k > 0.1 ? 'Отключён' : 'В работе',
        flywheel: `${rpm} об/мин`,
        volute: `${flow} кг/с`
      }
    };
  }
  if (scenarioId === 'pressure') {
    const p1 = (16.2 + 1.45 * k).toFixed(2);
    const lvl = (8.52 + 1.12 * k).toFixed(2);
    const tOut = (328.9 + 5.8 * k).toFixed(1);
    return {
      phase,
      headline: `${p1} МПа`,
      metrics: [
        ['Давление I контура', `${p1} МПа`, Number(p1) > 16.8 ? 'danger' : 'ok'],
        ['Уровень в КД', `${lvl} м`, k > 0.4 ? 'warning' : 'ok'],
        ['T выхода АЗ', `${tOut} °C`, Number(tOut) > 332 ? 'warning' : 'ok']
      ],
      pinValues: {
        spray: k > 0.5 ? 'Впрыск 100%' : 'Ожидание',
        level: `${lvl} м`,
        heaters: k > 0.1 ? 'ТЭН 100% (ручн.)' : 'Авто 32%'
      }
    };
  }
  if (scenarioId === 'sg') {
    const lvl = (2.4 - 0.78 * k).toFixed(2);
    const p2 = (7.0 + 0.52 * k).toFixed(2);
    const fw = Math.round(100 - 58 * k);
    return {
      phase,
      headline: `${lvl} м`,
      metrics: [
        ['Уровень в ПГ', `${lvl} м`, Number(lvl) < 2.0 ? 'danger' : 'ok'],
        ['Расход пит. воды', `${fw} %`, k > 0.2 ? 'warning' : 'ok'],
        ['Давление пара II к.', `${p2} МПа`, k > 0.5 ? 'warning' : 'ok']
      ],
      pinValues: {
        steam: `${p2} МПа`,
        tubes: k > 0.5 ? 'Оголение верха' : 'Погружены',
        level: `${lvl} м`
      }
    };
  }
  const elec = Math.round(1190 * (1 - k));
  const rpm = Math.round(3000 + 215 * Math.sin(k * Math.PI));
  const freq = (50 + 2.4 * Math.sin(k * Math.PI)).toFixed(2);
  return {
    phase,
    headline: `${elec} МВт`,
    metrics: [
      ['Выдача в сеть', `${elec} МВт`, k > 0.1 ? 'danger' : 'ok'],
      ['Обороты турбины', `${rpm} об/мин`, rpm > 3120 ? 'warning' : 'ok'],
      ['Частота генерации', `${freq} Гц`, Number(freq) > 51 ? 'warning' : 'ok']
    ],
    pinValues: {
      hp: `${rpm} об/мин`,
      gen: `${elec} МВт`,
      trafo: k > 0.1 ? 'ГВ разомкнут' : 'В сети 50 Гц'
    }
  };
}

export default function ScenarioFaultSimulator({ scenarioId = 'rcp' }) {
  const [sec, setSec] = useState(25);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setSec(25);
    setPlaying(false);
  }, [scenarioId]);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setSec((prev) => (prev >= 90 ? 0 : prev + 2));
    }, 180);
    return () => clearInterval(id);
  }, [playing]);

  const media = SCENARIO_MEDIA[scenarioId] || SCENARIO_MEDIA.rcp;
  const dyn = computeDynamics(scenarioId, sec);

  return (
    <div className="fault-3d-studio">
      {/* Заголовок узла и текущая фаза — спокойно над изображением, без плашек поверх 3D */}
      <div className="fault-stage-header">
        <strong>{media.unitName}</strong>
        <span className={`fault-phase-inline ${dyn.phase.state}`}>
          <i />
          <span>{dyn.phase.code}</span>
          <b className="mono">t = {sec} с</b>
        </span>
      </div>

      {/* Чистое объёмное изображение узла без наложенных рамочных плашек */}
      <div className="fault-3d-stage">
        <img src={media.image} alt={media.unitName} className="fault-3d-img" />
      </div>

      {/* Состояние ключевых частей узла — спокойная строка под изображением */}
      <div className="fault-parts-strip">
        {media.markers.map((m) => {
          const val = dyn.pinValues[m.id] || '—';
          const isAlert =
            sec >= 15 && (m.id === 'motor' || m.id === 'heaters' || m.id === 'level' || m.id === 'trafo');
          return (
            <div className={`fault-part-item ${isAlert ? 'alert' : ''}`} key={m.id}>
              <span>{m.label}</span>
              <strong className="mono">{val}</strong>
            </div>
          );
        })}
      </div>

      {/* Показатели динамики модели в выбранный момент времени */}
      <div className="fault-metrics-row">
        {dyn.metrics.map(([label, val, state]) => (
          <div className={`fault-metric-cell ${state}`} key={label}>
            <span>{label}</span>
            <strong className="mono">{val}</strong>
          </div>
        ))}
      </div>

      {/* Управление временной шкалой (0..90 с) */}
      <div className="fault-transport-deck">
        <div className="fault-transport-controls">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setPlaying((v) => !v)}
          >
            <UiIcon name={playing ? 'pause' : 'play'} size={14} />
            {playing ? 'Пауза' : 'Воспроизвести'}
          </button>

          <div className="segmented" aria-label="Быстрый переход по фазам">
            {[
              [0, '0 с · Старт'],
              [15, '15 с · Ввод'],
              [45, '45 с · Пик'],
              [90, '90 с · Финал']
            ].map(([t, lbl]) => (
              <button
                type="button"
                key={t}
                className={`segmented-btn ${Math.abs(sec - t) <= 4 ? 'selected' : ''}`}
                onClick={() => {
                  setPlaying(false);
                  setSec(t);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="fault-scrubber-wrap">
          <div className="fault-scrubber-track">
            <span className="fault-onset-mark" style={{ left: '16.6%' }} title="Момент ввода отказа (15 с)" />
            <span className="fault-scrubber-fill" style={{ width: `${(sec / 90) * 100}%` }} />
            <input
              type="range"
              min="0"
              max="90"
              step="1"
              value={sec}
              aria-label="Время развития сценария (секунды)"
              className="fault-scrubber-input"
              onChange={(e) => {
                setPlaying(false);
                setSec(Number(e.target.value));
              }}
            />
          </div>
          <div className="fault-scrubber-scale mono">
            <span>0 с</span>
            <span>15 с · отказ</span>
            <span>45 с</span>
            <span>90 с</span>
          </div>
        </div>
      </div>
    </div>
  );
}
