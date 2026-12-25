// Назначение файла: Интерактивная промышленная мнемосхема энергоблока ВВЭР-1200.
import React, { useState } from 'react';
import UiIcon from './UiIcon';

const stages = [
  {
    id: 'reactor',
    name: 'Реактор',
    code: 'I КОНТУР · АЗ',
    icon: 'activity',
    desc: 'Тепловая мощность активной зоны реактора ВВЭР-1200'
  },
  {
    id: 'steam',
    name: 'Парогенератор',
    code: 'ТЕПЛООБМЕН · ПГ',
    icon: 'gauge',
    desc: 'Уровень воды во втором контуре парогенератора'
  },
  {
    id: 'turbine',
    name: 'Турбина',
    code: 'ПАРОТУРБИНА',
    icon: 'pump',
    desc: 'Частота вращения вала паровой турбины'
  },
  {
    id: 'generator',
    name: 'Генератор',
    code: 'ВЫДАЧА В СЕТЬ',
    icon: 'bolt',
    desc: 'Активная электрическая мощность генератора'
  }
];

const pipeLabels = ['I к.', 'Пар', 'Вал'];

export default function PlantMimic({ telemetry = {} }) {
  const [selected, setSelected] = useState('reactor');
  const pumps = Array.isArray(telemetry.rcpStates) && telemetry.rcpStates.length === 4
    ? telemetry.rcpStates
    : [true, true, true, true];

  const readings = {
    reactor: [telemetry.power ?? '—', '%'],
    steam: [telemetry.sgLevel ?? '—', 'м'],
    turbine: [telemetry.rpm ?? '—', 'об/мин'],
    generator: [telemetry.electric ?? '—', 'МВт']
  };

  const offline = {
    reactor: Boolean(telemetry.scramActive),
    steam: false,
    turbine: telemetry.turbineStopValvesOpen === false,
    generator: telemetry.gridBreakerClosed === false
  };

  const active = stages.find((n) => n.id === selected) || stages[0];

  return (
    <div className="plant-mimic">
      <div className="plant-schematic-track" role="group" aria-label="Технологическая цепочка энергоблока">
        {stages.map((node, index) => (
          <React.Fragment key={node.id}>
            <button
              type="button"
              className={`mimic-node ${selected === node.id ? 'selected' : ''} ${offline[node.id] ? 'offline' : ''}`}
              onClick={() => setSelected(node.id)}
              aria-pressed={selected === node.id}
            >
              <div className="mimic-node-top">
                <span className="mimic-node-code">{node.code}</span>
                <UiIcon name={node.icon} size={16} />
              </div>
              <span className="mimic-node-name">{node.name}</span>
              <span className="mimic-node-val">
                <span>{readings[node.id][0]}</span>
                <small>{readings[node.id][1]}</small>
              </span>
              <span className="mimic-node-state">
                <span className={`status-dot ${offline[node.id] ? 'danger' : 'ok'}`} />
                {offline[node.id] ? 'Отключён' : 'В работе'}
              </span>
            </button>
            {index < stages.length - 1 && (
              <div className="mimic-pipe" aria-hidden="true">
                <span className="mimic-pipe-label">{pipeLabels[index]}</span>
                <div className="mimic-pipe-line" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="plant-mimic-footer">
        <div className="mimic-inspector">
          <div className="mimic-inspector-info">
            <small>Выбранный узел · {active.code}</small>
            <strong>{active.name}</strong>
            <p>{active.desc}</p>
          </div>
          <div className="mimic-inspector-val">
            {readings[active.id][0]} {readings[active.id][1]}
          </div>
        </div>

        <div className="rcp-matrix" aria-label="Состояние главных циркуляционных насосов">
          {pumps.map((running, idx) => (
            <div className={`rcp-cell ${running ? 'running' : 'stopped'}`} key={idx}>
              <div className="rcp-cell-head">
                <span>ГЦН-{idx + 1}</span>
                <span className={`status-dot ${running ? 'ok' : 'danger'}`} />
              </div>
              <small>{running ? 'В работе' : 'Отключён'}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
