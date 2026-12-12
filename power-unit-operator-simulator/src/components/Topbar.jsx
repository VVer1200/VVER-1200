// Назначение файла: Верхняя панель: название раздела, состояние связи (Гц / задержка) и переключение темы.
import React from 'react';
import './Topbar.css';
import UiIcon from './UiIcon';

export default function Topbar({
    title,
    subtitle,
    connectionStatus = 'disconnected',
    linkQuality = null,
    theme = 'dark',
    onToggleTheme = () => { },
}) {
    const statusInfo = {
        connected: ['Энергоблок ВВЭР-1200 в сети', 'Телеметрия в реальном времени (20 Гц)'],
        connecting: ['Подключение к симулятору...', 'Ожидание ответа WebSocket (порт 3000)'],
        disconnected: ['Симулятор не подключен', 'Запустите сервер симулятора (порт 3000)'],
    };

    let [stateText, stateSub] = statusInfo[connectionStatus] || statusInfo.disconnected;
    let dotClass = connectionStatus;

    if (connectionStatus === 'connected' && linkQuality) {
        if (linkQuality.stale) {
            dotClass = 'stale';
            stateText = 'ПАУЗА ТЕЛЕМЕТРИИ (> 500 мс)';
            stateSub = `Нет пакетов ${linkQuality.lastPacketAgeMs} мс (${linkQuality.hz} Гц)`;
        }
        else {
            stateText = `ОНЛАЙН (${linkQuality.hz} Гц)`;
            stateSub = `Телеметрия в реальном времени · пауза ${linkQuality.lastPacketAgeMs} мс`;
        }
    }

    return (<header className="topbar">
      <div className="topbar-copy">
        <div className="breadcrumb">ЛАЭС / ТРЕНАЖЕР ВВЭР-1200 / {title.toUpperCase()}</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="top-right">
        <button type="button" className="theme-toggle" onClick={onToggleTheme} aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'} title="Переключить оформление">
          <span aria-hidden="true"><UiIcon name={theme === 'dark' ? 'sun' : 'moon'} size={18}/></span>
          <span>{theme === 'dark' ? 'Светлая' : 'Тёмная'}</span>
        </button>
        <div className="plant-state">
          <span className={dotClass}/>
          <div>
            <b>{stateText}</b>
            <small>{stateSub}</small>
          </div>
        </div>
        <div className="instructor-mark">ИН</div>
        <div className="instructor-meta">
          <b>Рабочее место инструктора</b>
          <small>Блочный щит управления</small>
        </div>
      </div>
    </header>);
}
