// Назначение файла: Индивидуальная боковая навигация тренажёра ВВЭР-1200 (без дублирования статуса связи).
import React from 'react';
import ReactorLogo from './ReactorLogo';
import UiIcon from './UiIcon';

const navGroups = [
  {
    label: 'Эксплуатация',
    items: [
      ['dashboard', 'dashboard', 'Главная'],
      ['live', 'activity', 'Мониторинг'],
      ['create', 'calendar', 'Планирование']
    ]
  },
  {
    label: 'Исследование',
    items: [
      ['scenarios', 'layers', 'Сценарии'],
      ['journal', 'list', 'Журнал действий'],
      ['results', 'chart', 'Результаты']
    ]
  }
];

export default function Sidebar({
  page,
  setPage,
  collapsed = false,
  onToggleCollapse
}) {
  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-top">
        <ReactorLogo compact={collapsed} />
        {typeof onToggleCollapse === 'function' && !collapsed && (
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleCollapse}
            aria-label="Свернуть боковую панель"
            title="Свернуть панель"
          >
            <UiIcon name="panelLeft" size={16} />
          </button>
        )}
      </div>

      <nav className="sidebar-nav" aria-label="Разделы рабочего пространства">
        {navGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            <div className="nav-group-label">{group.label}</div>
            {group.items.map(([id, icon, text]) => (
              <button
                type="button"
                key={id}
                className={`nav-item ${page === id ? 'active' : ''}`}
                onClick={() => setPage(id)}
                title={collapsed ? text : undefined}
                aria-current={page === id ? 'page' : undefined}
              >
                <span className="nav-icon">
                  <UiIcon name={icon} size={18} />
                </span>
                <span className="nav-label">{text}</span>
                {id === 'live' && <span className="nav-live-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-unit">
          <b>ЛАЭС · ВВЭР-1200</b>
          <small>Учебная модель БЩУ</small>
        </div>
        {typeof onToggleCollapse === 'function' && collapsed && (
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleCollapse}
            aria-label="Развернуть боковую панель"
            title="Развернуть панель"
          >
            <UiIcon name="panelLeft" size={16} />
          </button>
        )}
      </div>
    </aside>
  );
}
