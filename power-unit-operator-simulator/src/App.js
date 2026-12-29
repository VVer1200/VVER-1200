// Назначение файла: Главный компонент приложения: кокпит-оболочка, маршрутизация, состояние сессии, журнал и телеметрия.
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
  dashboard: ['Главная', 'Цифровой двойник энергоблока ВВЭР-1200'],
  create: ['Планирование', 'Визуальный конструктор учебной сессии'],
  live: ['Мониторинг', 'Интерактивная инженерная станция и пульт воздействий'],
  journal: ['Журнал действий', 'Хронология событий и сигнализаций БЩУ'],
  results: ['Результаты', 'Аналитика эффективности и архив смен'],
  scenarios: ['Сценарии', 'Библиотека объёмных инженерных симуляций']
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
    const runtimeConfig = (typeof window !== 'undefined' && window.__VVER_UI_CONFIG__) || {};
    // Текущий раздел определяет, какая страница отображается без перезагрузки.
    const [page, setPage] = useState('dashboard');
    // Тема сохраняется в браузере, чтобы выбор не сбрасывался при обновлении.
    const [theme, setTheme] = useState(() => {
        try {
            const saved = localStorage.getItem('vver-theme');
            if (saved === 'light' || saved === 'dark') {
                return saved;
            }
            return runtimeConfig.defaultTheme === 'light' ? 'light' : 'dark';
        }
        catch {
            return runtimeConfig.defaultTheme === 'light' ? 'light' : 'dark';
        }
    });
    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem('vver-theme', theme);
        }
        catch { }
    }, [theme]);
    const [journal, setJournal] = useState(() => JSON.parse(localStorage.getItem('vver-journal') || 'null') || initialJournal);
    const [session, setSession] = useState(() => JSON.parse(localStorage.getItem('vver-session') || 'null') || initialSession);
    const [telemetry, setTelemetry] = useState(initialTelemetry);
    const [connectionStatus, setConnectionStatus] = useState('connecting');
    useEffect(() => {
        localStorage.setItem('vver-journal', JSON.stringify(journal));
    }, [journal]);
    useEffect(() => {
        localStorage.setItem('vver-session', JSON.stringify(session));
    }, [session]);
    // Подключение к серверу симулятора ВВЭР-1200 и подписка на события
    useEffect(() => {
        const wsUrl = (typeof window !== 'undefined' && window.__VVER_UI_CONFIG__ && window.__VVER_UI_CONFIG__.wsUrl) || undefined;
        simulatorService.connect(wsUrl);
        const unsubTelemetry = simulatorService.onTelemetry((realTel) => {
            setTelemetry(realTel);
        });
        const unsubStatus = simulatorService.onStatusChange((status) => {
            setConnectionStatus(status);
        });
        const unsubAlarm = simulatorService.onAlarm(({ text }) => {
            setJournal((current) => [
                ...current,
                { time: nowTime(), type: 'alarm', text: `Сигнализация БЩУ: ${text}` },
            ]);
        });
        return () => {
            unsubTelemetry();
            unsubStatus();
            unsubAlarm();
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
    <div className="cockpit-shell">
      <div className="cockpit-chrome">
        <Topbar
          title={titles[page][0]}
          subtitle={titles[page][1]}
          connectionStatus={connectionStatus}
          theme={theme}
          onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
        />
        <Sidebar page={page} setPage={setPage} connectionStatus={connectionStatus} />
      </div>

      <div className="main-area">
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
