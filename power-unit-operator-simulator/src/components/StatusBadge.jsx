// Назначение файла: Компактный семантический индикатор технологического состояния.
import React from 'react';

export default function StatusBadge({ type = 'normal', children }) {
  return <span className={`status-badge ${type}`}>{children}</span>;
}
