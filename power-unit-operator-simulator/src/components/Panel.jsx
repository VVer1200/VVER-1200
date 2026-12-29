// Назначение файла: Универсальная панель рабочего пространства с заголовком и действиями.
import React from 'react';

export default function Panel({ title, subtitle, meta, children, className = '', flush = false }) {
  return (
    <section className={`panel ${className}`}>
      {(title || meta) && (
        <div className="panel-head">
          <div className="panel-head-title">
            {title && <h3>{title}</h3>}
            {subtitle && <span className="panel-head-sub">{subtitle}</span>}
          </div>
          {meta && <div>{meta}</div>}
        </div>
      )}
      <div className={flush ? 'panel-body-flush' : 'panel-body'}>{children}</div>
    </section>
  );
}
