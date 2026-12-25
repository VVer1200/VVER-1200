// Назначение файла: Боковая навигация по разделам панели инструктора с поддержкой сворачивания.
import React from 'react';
import ReactorLogo from './ReactorLogo';
import UiIcon from './UiIcon';

const navGroups = [
  {
    label: 'Управление',
    items: [
      ['dashboard', 'dashboard', 'Главная'],
      ['create', 'calendar', 'Планирование'],
      ['live', 'activity', 'Мониторинг']
    ]
  },
  {
    label: 'Анализ и база',
    items: [
      ['journal', 'list', 'Журнал действий'],
      ['results', 'chart', 'Результаты'],
      ['scenarios', 'layers', 'Сценарии']
    ]
  }
];

export default function Sidebar({
  page,
  setPage,
  connectionStatus = 'disconnected',
  collapsed = false,
  onToggleCollapse
}) {
  const statusLabels = {
    connected: ['Симулятор онлайн', 'Телеметрия 20 Гц'],
    connecting: ['Подключение...', 'ws://localhost:3000'],
    disconnected: ['Нет связи с моделью', 'Порт 3000 недоступен']
  };
  const [statusTitle, statusSub] = statusLabels[connectionStatus] || statusLabels.disconnected;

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

      <nav className="sidebar-nav" aria-label="Разделы панели инструктора">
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
                  <UiIcon name={icon} size={17} />
                </span>
                <span className="nav-label">{text}</span>
                {id === 'live' && <span className="nav-live-dot" aria-hidden="true" />}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        {typeof onToggleCollapse === 'function' && collapsed && (
          <button
            type="button"
            className="btn-icon"
            style={{ width: '100%' }}
            onClick={onToggleCollapse}
            aria-label="Развернуть боковую панель"
            title="Развернуть панель"
          >
            <UiIcon name="panelLeft" size={16} />
          </button>
        )}
        <div className="sidebar-status" title={`${statusTitle} — ${statusSub}`}>
          <span className={`status-dot ${connectionStatus}`} />
          <div className="sidebar-status-text">
            <strong>{statusTitle}</strong>
            <small>{statusSub}</small>
          </div>
        </div>
        <div className="sidebar-unit">ЛАЭС · ВВЭР-1200</div>
      </div>
    </aside>
  );
}
