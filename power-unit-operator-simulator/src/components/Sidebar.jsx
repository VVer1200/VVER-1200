// Назначение файла: Спокойная горизонтальная навигация без декоративных технических меток.
import React from 'react';
import UiIcon from './UiIcon';

const PRIMARY_ITEMS = [
  { id: 'dashboard', label: 'Главная', icon: 'home' },
  { id: 'live', label: 'Мониторинг', icon: 'activity' },
  { id: 'create', label: 'Планирование', icon: 'calendar' }
];

const RESEARCH_ITEMS = [
  { id: 'scenarios', label: 'Сценарии', icon: 'layers' },
  { id: 'journal', label: 'Журнал действий', icon: 'book' },
  { id: 'results', label: 'Результаты', icon: 'chart' }
];

export default function Sidebar({ page, setPage }) {
  return (
    <nav className="cockpit-nav-bar" aria-label="Разделы тренажёра ВВЭР-1200">
      <div className="cockpit-nav-groups">
        {PRIMARY_ITEMS.map((item) => {
          const isActive = page === item.id;
          return (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <UiIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <span className="cockpit-nav-sep" aria-hidden="true" />

        {RESEARCH_ITEMS.map((item) => {
          const isActive = page === item.id;
          return (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <UiIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
