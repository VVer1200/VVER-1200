// Назначение файла: Промышленный знак тренажёра ВВЭР-1200.
import React from 'react';

export default function ReactorLogo({ compact = false }) {
  return (
    <div className={`reactor-logo ${compact ? 'compact' : ''}`}>
      <div className="reactor-mark" aria-hidden="true">
        1200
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
