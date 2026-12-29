// Назначение файла: Измерительный канал телеметрии с значением, единицей измерения и нормативом.
import React from 'react';

export default function TelemetryCard({ label, value, unit, range, state = 'normal' }) {
  const ariaLabel =
    state === 'normal'
      ? 'Норма'
      : state === 'warning'
        ? 'Предупреждение'
        : 'Критическое состояние';

  return (
    <div className={`telemetry-card ${state}`}>
      <div className="telemetry-label">
        <span>{label}</span>
        <span className={`telemetry-state-dot ${state}`} role="img" aria-label={ariaLabel} />
      </div>
      <div className="telemetry-value">
        <span>{value}</span>
        {unit && <small>{unit}</small>}
      </div>
      <div className="telemetry-range">{range}</div>
    </div>
  );
}
