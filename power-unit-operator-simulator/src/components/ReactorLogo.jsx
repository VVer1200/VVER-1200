// Назначение файла: Инженерный векторный логотип энергоблока ВВЭР-1200.
import React from 'react';

export default function ReactorLogo({ compact = false }) {
  return (
    <div className={`reactor-logo ${compact ? 'compact' : ''}`}>
      <div className="reactor-emblem" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <ellipse
            cx="12"
            cy="12"
            rx="9.5"
            ry="4.2"
            stroke="var(--accent)"
            strokeWidth="1.4"
            transform="rotate(30 12 12)"
          />
          <ellipse
            cx="12"
            cy="12"
            rx="9.5"
            ry="4.2"
            stroke="var(--accent)"
            strokeWidth="1.4"
            opacity="0.72"
            transform="rotate(-30 12 12)"
          />
          <ellipse
            cx="12"
            cy="12"
            rx="9.5"
            ry="4.2"
            stroke="var(--text-secondary)"
            strokeWidth="1.2"
            opacity="0.55"
            transform="rotate(90 12 12)"
          />
          <circle cx="12" cy="12" r="2.4" fill="var(--accent)" />
        </svg>
      </div>
      {!compact && (
        <div className="reactor-logo-text">
          <strong>ВВЭР-1200</strong>
          <span>ЛАЭС · Панель БЩУ</span>
        </div>
      )}
    </div>
  );
}
