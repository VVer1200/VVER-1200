// Назначение файла: Верхняя панель: название раздела, состояние связи и переключение темы.
import React from 'react';
import UiIcon from './UiIcon';

export default function Topbar({
  title,
  subtitle,
  connectionStatus = 'disconnected',
  theme = 'dark',
  onToggleTheme = () => {}
}) {
  const statusInfo = {
    connected: ['Энергоблок ВВЭР-1200 в сети', 'Телеметрия в реальном времени (20 Гц)'],
    connecting: ['Подключение к симулятору...', 'Ожидание ответа WebSocket (порт 3000)'],
    disconnected: ['Симулятор не подключен', 'Запустите сервер симулятора (порт 3000)']
  };
  const [stateText, stateSub] = statusInfo[connectionStatus] || statusInfo.disconnected;

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="breadcrumb">ЛАЭС / ТРЕНАЖЕР ВВЭР-1200 / {title.toUpperCase()}</div>
        <div className="topbar-heading-row">
          <h1>{title}</h1>
          {subtitle && <span className="topbar-subtitle">{subtitle}</span>}
        </div>
      </div>

      <div className="topbar-right">
        <div className="plant-state">
          <span className={`status-dot ${connectionStatus}`} />
          <div className="plant-state-text">
            <b>{stateText}</b>
            <small>{stateSub}</small>
          </div>
        </div>

        <span className="topbar-divider" aria-hidden="true" />

        <button
          type="button"
          className="theme-toggle"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          title="Переключить цветовую тему"
        >
          <UiIcon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
          <span>{theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>
        </button>

        <div className="instructor-meta">
          <b>Рабочее место инструктора</b>
          <small>Блочный щит управления</small>
        </div>
      </div>
    </header>
  );
}
