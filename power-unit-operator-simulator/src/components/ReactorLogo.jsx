// Назначение файла: Индивидуальный архитектурный знак энергоблока ВВЭР-1200.
import React from 'react';

export default function ReactorLogo({ compact = false }) {
  return (
    <div className={`reactor-logo ${compact ? 'compact' : ''}`}>
      <div className="reactor-emblem" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
          <polygon
            points="12,2.5 20.2,7.2 20.2,16.8 12,21.5 3.8,16.8 3.8,7.2"
            stroke="var(--accent)"
            strokeWidth="1.7"
          />
          <polygon
            points="12,6.8 16.4,9.4 16.4,14.6 12,17.2 7.6,14.6 7.6,9.4"
            stroke="var(--telemetry)"
            strokeWidth="1.3"
          />
          <circle cx="12" cy="12" r="2.2" fill="var(--accent)" />
        </svg>
      </div>
      {!compact && (
        <div className="reactor-logo-text">
          <strong>ВВЭР-1200</strong>
          <span>ЛАЭС · БЩУ</span>
        </div>
      )}
    </div>
  );
}
