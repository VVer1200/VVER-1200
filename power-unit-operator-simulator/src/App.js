// Назначение файла: Главный компонент приложения: навигация, состояние сессии, журнал и подключение к модели.
import React, { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import DashboardPage from './pages/DashboardPage';
import CreateTrainingPage from './pages/CreateTrainingPage';
import LiveMonitorPage from './pages/LiveMonitorPage';
import JournalPage from './pages/JournalPage';
import ResultsPage from './pages/ResultsPage';
import ScenariosPage from './pages/ScenariosPage';
import { operators, scenarios, initialJournal, results } from './data/mockData';
import { nowTime } from './utils/formatters';
import simulatorService from './services/simulatorService';

const titles = {
  dashboard: ['Главная', 'Текущие показатели энергоблока и состояние учебной сессии'],
  create: ['Планирование', 'Настройка параметров и запуск тренировки или экзамена'],
  live: ['Мониторинг', 'Контроль телеметрии ВВЭР-1200 и управление воздействиями'],
  journal: ['Журнал действий', 'Хронология событий оператора, инструктора и сигнализаций БЩУ'],
  results: ['Результаты', 'Аналитика прохождений и архив учебных сессий'],
  scenarios: ['Сценарии', 'Библиотека учебных и внештатных технологических ситуаций']
};

const initialSession = {
  active: true,
  mode: 'Тренировка',
  difficulty: 'Средняя',
  operatorId: 1,
  scenarioId: 'rcp',
  elapsed: 367
};

const initialTelemetry = {
  power: 100.0,
  powerMW: 3200.0,
  primaryPressure: 16.2,
  outletTemp: 328.9,
  inletTemp: 298.2,
  deltaT: 30.7,
  sgLevel: 2.4,
  secondaryPressure: 7.0,
  electric: 1190,
  rpm: 3000,
  freq: 50.0,
  flowPrimKgS: 17600,
  levelPzrM: 8.52,
  rcpStates: [true, true, true, true],
  rcpCountActive: 4,
  scramActive: false,
  turbineStopValvesOpen: true,
  gridBreakerClosed: true,
  lamps: {},
  isRealData: false
};

const MAX_HISTORY_POINTS = 120;

export default function App() {
  const [page, setPage] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('vver-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('vver-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const [journal, setJournal] = useState(
    () => JSON.parse(localStorage.getItem('vver-journal') || 'null') || initialJournal
  );
  const [session, setSession] = useState(
    () => JSON.parse(localStorage.getItem('vver-session') || 'null') || initialSession
  );
  const [telemetry, setTelemetry] = useState(initialTelemetry);
  const [telemetryHistory, setTelemetryHistory] = useState(() =>
    Array.from({ length: 16 }, () => ({
      power: initialTelemetry.power,
      primaryPressure: initialTelemetry.primaryPressure,
      outletTemp: initialTelemetry.outletTemp,
      sgLevel: initialTelemetry.sgLevel
    }))
  );
  const [connectionStatus, setConnectionStatus] = useState('connecting');

  useEffect(() => {
    localStorage.setItem('vver-journal', JSON.stringify(journal));
  }, [journal]);

  useEffect(() => {
    localStorage.setItem('vver-session', JSON.stringify(session));
  }, [session]);

  useEffect(() => {
    simulatorService.connect();
    const unsubTelemetry = simulatorService.onTelemetry((realTel) => {
      setTelemetry(realTel);
      setTelemetryHistory((prev) => {
        const nextPoint = {
          power: realTel.power,
          primaryPressure: realTel.primaryPressure,
          outletTemp: realTel.outletTemp,
          sgLevel: realTel.sgLevel
        };
        const next = prev.length >= MAX_HISTORY_POINTS ? prev.slice(1) : prev.slice();
        next.push(nextPoint);
        return next;
      });
    });
    const unsubStatus = simulatorService.onStatusChange((status) => {
      setConnectionStatus(status);
    });
    const unsubAlarm = simulatorService.onAlarm(({ text }) => {
      setJournal((current) => [
        ...current,
        { time: nowTime(), type: 'alarm', text: `Сигнализация БЩУ: ${text}` }
      ]);
    });
    return () => {
      unsubTelemetry();
      unsubStatus();
      unsubAlarm();
    };
  }, []);

  useEffect(() => {
    if (!session.active) return undefined;
    const timer = setInterval(() => {
      setSession((current) => ({ ...current, elapsed: current.elapsed + 1 }));
    }, 1000);
    return () => clearInterval(timer);
  }, [session.active]);

  const operator = operators.find((item) => item.id === session.operatorId) || operators[0];
  const scenario = scenarios.find((item) => item.id === session.scenarioId) || scenarios[0];

  const addLog = (type, text) => {
    setJournal((current) => [...current, { time: nowTime(), type, text }]);
  };

  const startSession = (data) => {
    setSession({ ...data, active: true, elapsed: 0 });
    simulatorService.resetSim();
    setJournal([
      {
        time: nowTime(),
        type: 'system',
        text: `${data.mode} запущен. Подключение к математической модели энергоблока активно.`
      }
    ]);
    setPage('live');
  };

  const finishSession = () => {
    addLog('system', `${session.mode} завершен. Журнал сохранен для последующего разбора.`);
    setSession((current) => ({ ...current, active: false }));
    setPage('results');
  };

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        page={page}
        setPage={setPage}
        connectionStatus={connectionStatus}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
      />
      <div className="main-area">
        <Topbar
          title={titles[page][0]}
          subtitle={titles[page][1]}
          connectionStatus={connectionStatus}
          theme={theme}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        />
        <main className="content">
          {page === 'dashboard' && (
            <DashboardPage
              session={session}
              operator={operator}
              scenario={scenario}
              journal={journal}
              telemetry={telemetry}
              setPage={setPage}
              connectionStatus={connectionStatus}
            />
          )}
          {page === 'create' && (
            <CreateTrainingPage scenarios={scenarios} onStart={startSession} />
          )}
          {page === 'live' && (
            <LiveMonitorPage
              session={session}
              operator={operator}
              scenario={scenario}
              telemetry={telemetry}
              telemetryHistory={telemetryHistory}
              connectionStatus={connectionStatus}
              addLog={addLog}
              onFinish={finishSession}
            />
          )}
          {page === 'journal' && (
            <JournalPage
              journal={journal}
              session={session}
              operator={operator}
              scenario={scenario}
            />
          )}
          {page === 'results' && <ResultsPage rows={results} />}
          {page === 'scenarios' && <ScenariosPage scenarios={scenarios} setPage={setPage} />}
        </main>
      </div>
    </div>
  );
}
