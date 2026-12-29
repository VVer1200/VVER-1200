// Назначение файла: Строка хронологии событий с кодом источника, описанием и временной отметкой.
import React from 'react';
import { typeLabel } from '../utils/formatters';

export default function EventRow({ event }) {
  const code = { student: 'OP', instructor: 'IN', alarm: '!', system: 'SYS' }[event.type] || 'SYS';
  return (
    <div className={`event-row ${event.type}`}>
      <span className="event-code">{code}</span>
      <div className="event-row-body">
        <b>{event.text}</b>
        <small>{typeLabel(event.type)}</small>
      </div>
      <time>{event.time}</time>
    </div>
  );
}
