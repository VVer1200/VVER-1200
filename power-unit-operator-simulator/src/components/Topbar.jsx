// Назначение файла: Чистый верхний мостик кокпита без декоративных плашек и лишних подзаголовков.
import React from 'react';
import ReactorLogo from './ReactorLogo';
import UiIcon from './UiIcon';

const STATUS_META = {
  connected: {
    title: 'Энергоблок ВВЭР-1200 в сети',
    sub: 'Телеметрия в реальном времени (20 Гц)'
  },
  connecting: {
    title: 'Подключение к модели',
    sub: 'Установка WebSocket-канала (порт 3000)'
  },
  disconnected: {
    title: 'Симулятор не подключен',
    sub: 'Запустите сервер симулятора (порт 3000)'
  }
};

export default function Topbar({
  title,
  subtitle,
  connectionStatus = 'disconnected',
  theme = 'dark',
  onToggleTheme
}) {
  const status = STATUS_META[connectionStatus] || STATUS_META.disconnected;

  return (
    <header className="topbar">
      <div className="topbar-brand">
        <ReactorLogo size={32} />
        <span className="topbar-brand-title">ВВЭР-1200</span>
        <span className="sr-only">ЛАЭС / ТРЕНАЖЕР ВВЭР-1200 / {title.toUpperCase()}</span>
      </div>

      <div className="topbar-crest">
        <h1 className="topbar-title">{title}</h1>
        {subtitle && <span className="sr-only">{subtitle}</span>}
      </div>

      <div className="topbar-right">
        <span className="topbar-workspace-tag">Рабочее место инструктора</span>

        <div className={`connection-inline ${connectionStatus}`} role="status" title={status.sub}>
          <span className="connection-pill-dot" aria-hidden="true" />
          <span className="connection-pill-title">{status.title}</span>
          <span className="sr-only">{status.sub}</span>
        </div>

        {onToggleTheme && (
          <button
            type="button"
            className="theme-toggle"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
            aria-label={theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему'}
          >
            <UiIcon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
            <span>{theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
