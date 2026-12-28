// Назначение файла: Event Trace Explorer — рабочая среда анализа событий учебной сессии ВВЭР-1200.
import React, { useMemo, useRef, useState } from 'react';
import JournalTimeline, { parseTimeSec } from '../components/JournalTimeline';
import UiIcon from '../components/UiIcon';
import { formatTime, typeLabel } from '../utils/formatters';

const FILTERS = [
  ['all', 'Все события'],
  ['student', 'Оператор'],
  ['instructor', 'Инструктор'],
  ['alarm', 'Сигнализация'],
  ['system', 'Система']
];

const CATEGORY_META = [
  { id: 'student', label: 'Оператор', color: '#38c8ff' },
  { id: 'instructor', label: 'Инструктор', color: '#eab308' },
  { id: 'alarm', label: 'Сигнализация', color: '#f04b5a' },
  { id: 'system', label: 'Система', color: '#8da8c4' }
];

export default function JournalPage({ journal = [], session = {}, operator = {}, scenario = {} }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [reverse, setReverse] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [clusterIndices, setClusterIndices] = useState([]);
  const rowRefs = useRef({});

  const counts = useMemo(() => {
    const acc = { all: journal.length, student: 0, instructor: 0, alarm: 0, system: 0 };
    for (let i = 0; i < journal.length; i += 1) {
      const t = journal[i].type;
      if (acc[t] !== undefined) acc[t] += 1;
    }
    return acc;
  }, [journal]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return journal.filter(
      (e) =>
        (filter === 'all' || e.type === filter) &&
        (!q || `${e.text} ${e.time}`.toLowerCase().includes(q))
    );
  }, [journal, filter, query]);

  const rows = useMemo(() => (reverse ? [...filtered].reverse() : filtered), [filtered, reverse]);
  const selectedEvent = selectedIdx !== null && rows[selectedIdx] ? rows[selectedIdx] : null;

  // Фактический временной охват отфильтрованного журнала для положения выбранного события
  const timeBounds = useMemo(() => {
    const secs = rows.map((r) => parseTimeSec(r.time)).filter((v) => v !== null);
    if (!secs.length) return null;
    const min = Math.min(...secs);
    const max = Math.max(...secs);
    return { min, max, span: Math.max(1, max - min) };
  }, [rows]);

  const selectedTimePos = useMemo(() => {
    if (!selectedEvent || !timeBounds) return null;
    const sec = parseTimeSec(selectedEvent.time);
    if (sec === null) return null;
    const offsetSec = Math.max(0, sec - timeBounds.min);
    const pct = timeBounds.max === timeBounds.min ? 50 : ((sec - timeBounds.min) / timeBounds.span) * 100;
    return { offsetSec, pct: Math.max(0, Math.min(100, pct)) };
  }, [selectedEvent, timeBounds]);

  const handleSelectFromTimeline = (idx) => {
    setClusterIndices([]);
    setSelectedIdx(idx);
    if (idx !== null && rowRefs.current[idx]) {
      rowRefs.current[idx].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const handleSelectCluster = (indices) => {
    setClusterIndices(indices);
    if (indices.length && rowRefs.current[indices[0]]) {
      rowRefs.current[indices[0]].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const handleSelectRow = (idx) => {
    setClusterIndices([]);
    setSelectedIdx(selectedIdx === idx ? null : idx);
  };

  const exportCsv = () => {
    const csv =
      '\uFEFFВремя;Тип;Событие\n' +
      filtered
        .map((e) =>
          [e.time, typeLabel(e.type), e.text]
            .map((v) => '"' + String(v || '').replace(/"/g, '""') + '"')
            .join(';')
        )
        .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'journal-vver1200.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const stepSelection = (delta) => {
    if (!rows.length) return;
    setClusterIndices([]);
    const next = selectedIdx === null ? 0 : Math.max(0, Math.min(rows.length - 1, selectedIdx + delta));
    setSelectedIdx(next);
    if (rowRefs.current[next]) {
      rowRefs.current[next].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };

  const totalJournal = Math.max(1, journal.length);

  return (
    <div className="trace-page">
      {/* 6.1. Компактная верхняя сводка смены + горизонтальное распределение категорий */}
      <header className="surface-panel trace-summary-panel">
        <div className="trace-summary-top">
          <div className="trace-summary-info">
            <h2>{`${session.mode || 'Сессия'}: журнал действий`}</h2>
            <div className="trace-summary-meta">
              <span>
                Оператор: <strong>{operator.name || '—'}</strong>
              </span>
              <span>
                Сценарий: <strong>{scenario.title || '—'}</strong>
              </span>
              <span>
                Длительность: <strong className="mono">{formatTime(session.elapsed || 0)}</strong>
              </span>
              <span>
                Записей: <strong className="mono">{journal.length}</strong>
              </span>
              <span>
                Сигнализаций: <strong className="mono">{counts.alarm}</strong>
              </span>
            </div>
          </div>

          <button type="button" className="btn btn-primary" onClick={exportCsv}>
            <UiIcon name="download" size={16} />
            Экспорт CSV
          </button>
        </div>

        {/* Компактная горизонтальная диаграмма распределения событий по категориям */}
        <div className="trace-dist-row">
          <div className="trace-dist-bar" aria-label="Распределение событий по категориям">
            {CATEGORY_META.map((cat) => {
              const cnt = counts[cat.id] || 0;
              if (!cnt) return null;
              return (
                <span
                  key={cat.id}
                  style={{
                    width: `${(cnt / totalJournal) * 100}%`,
                    background: cat.color
                  }}
                  title={`${cat.label}: ${cnt}`}
                />
              );
            })}
          </div>
          <div className="trace-dist-legend">
            {CATEGORY_META.map((cat) => (
              <span key={cat.id} className="trace-dist-item">
                <i style={{ background: cat.color }} />
                <span>{cat.label}</span>
                <b className="mono">{counts[cat.id]}</b>
              </span>
            ))}
          </div>
        </div>
      </header>

      {/* 6.2 & 6.3. Основная станция трассировки: плотность + 4 дорожки + кластеризация */}
      <section className="surface-panel trace-timeline-panel">
        <JournalTimeline
          rows={rows}
          selectedIdx={selectedIdx}
          onSelect={handleSelectFromTimeline}
          onSelectCluster={handleSelectCluster}
        />
      </section>

      {/* 6.4 & 6.5. Нижняя рабочая область: таблица событий слева + контекстный инспектор справа */}
      <div className="trace-bottom-split">
        <section className="surface-panel trace-table-panel">
          <div className="trace-table-controls">
            <div className="underline-tabs" role="group" aria-label="Фильтр по источнику события">
              {FILTERS.map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  className={`underline-tab ${filter === id ? 'active' : ''}`}
                  onClick={() => {
                    setFilter(id);
                    setSelectedIdx(null);
                    setClusterIndices([]);
                  }}
                >
                  {label}
                  <span className="underline-tab-count" aria-hidden="true">
                    {counts[id]}
                  </span>
                </button>
              ))}
            </div>

            <div className="trace-search-actions">
              <div className="search-box trace-search-box">
                <span className="search-box-icon" aria-hidden="true">
                  <UiIcon name="search" size={15} />
                </span>
                <input
                  type="search"
                  className="input"
                  placeholder="Поиск по тексту или времени..."
                  aria-label="Поиск по событиям журнала"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelectedIdx(null);
                    setClusterIndices([]);
                  }}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setReverse((v) => !v);
                  setSelectedIdx(null);
                  setClusterIndices([]);
                }}
              >
                <UiIcon name="filter" size={15} />
                {reverse ? 'Сначала новые' : 'Сначала старые'}
              </button>
            </div>
          </div>

          <div className="data-table-wrap">
            {rows.length > 0 ? (
              <table className="data-table trace-table">
                <thead>
                  <tr>
                    <th style={{ width: '112px' }}>Время</th>
                    <th style={{ width: '204px' }}>Категория</th>
                    <th>Описание события</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((ev, idx) => (
                    <tr
                      key={`${ev.time}-${idx}`}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      className={`clickable ${selectedIdx === idx ? 'selected' : ''} ${
                        clusterIndices.includes(idx) ? 'in-cluster' : ''
                      }`}
                      onClick={() => handleSelectRow(idx)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectRow(idx);
                        }
                      }}
                    >
                      <td className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 500 }}>
                        {ev.time}
                      </td>
                      <td>
                        <span className={`journal-type-pill ${ev.type}`}>
                          <i />
                          {typeLabel(ev.type)}
                        </span>
                      </td>
                      <td className="explorer-event-desc">{ev.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="empty-state">Событий по заданным условиям фильтрации не найдено.</div>
            )}
          </div>
        </section>

        {/* Инспектор выбранного события или сводка распределения */}
        <aside className="surface-panel trace-inspector-panel" role="region" aria-label="Инспектор события">
          <div className="surface-panel-head">
            <span className="surface-panel-title">
              {selectedEvent ? `Событие #${selectedIdx + 1}` : 'Сводка журнала'}
            </span>
            {selectedEvent && (
              <button
                type="button"
                className="btn-icon"
                onClick={() => {
                  setSelectedIdx(null);
                  setClusterIndices([]);
                }}
                aria-label="Сбросить выбор события"
              >
                <UiIcon name="x" size={15} />
              </button>
            )}
          </div>

          <div className="trace-inspector-body" key={selectedEvent ? `ev-${selectedIdx}` : 'summary'}>
            {selectedEvent ? (
              <>
                <div className="trace-inspector-time-row">
                  <strong className="mono">{selectedEvent.time}</strong>
                  <span className={`journal-type-pill ${selectedEvent.type}`}>
                    <i />
                    {typeLabel(selectedEvent.type)}
                  </span>
                </div>

                <p className="trace-inspector-desc">{selectedEvent.text}</p>

                {selectedTimePos && (
                  <div className="trace-position-card">
                    <div className="trace-position-head">
                      <span>Положение на шкале</span>
                      <span className="mono">+{formatTime(selectedTimePos.offsetSec)} от 1-й записи</span>
                    </div>
                    <div className="trace-position-track">
                      <span
                        className="trace-position-dot"
                        style={{ left: `${selectedTimePos.pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {clusterIndices.length > 1 && (
                  <div className="trace-cluster-list">
                    <span className="trace-cluster-title">
                      Записи в выбранном кластере ({clusterIndices.length}):
                    </span>
                    {clusterIndices.map((ci) => (
                      <button
                        type="button"
                        key={ci}
                        className={`trace-cluster-item ${selectedIdx === ci ? 'active' : ''}`}
                        onClick={() => setSelectedIdx(ci)}
                      >
                        <span className="mono">{rows[ci]?.time}</span>
                        <span>{rows[ci]?.text}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="explorer-step-nav">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={selectedIdx <= 0}
                    onClick={() => stepSelection(-1)}
                  >
                    ← Предыдущая
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={selectedIdx >= rows.length - 1}
                    onClick={() => stepSelection(1)}
                  >
                    Следующая →
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="trace-inspector-hint">
                  Выберите маркер на временной шкале или строку в таблице для детального разбора
                  записи.
                </p>

                <div className="trace-stats-bars">
                  {CATEGORY_META.map((cat) => {
                    const cnt = counts[cat.id] || 0;
                    const pct = Math.round((cnt / totalJournal) * 100);
                    return (
                      <div className="trace-stat-bar-item" key={cat.id}>
                        <div className="trace-stat-bar-head">
                          <span>{cat.label}</span>
                          <span className="mono">
                            {cnt} ({pct}%)
                          </span>
                        </div>
                        <div className="trace-stat-bar-track">
                          <span style={{ width: `${pct}%`, background: cat.color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <dl className="trace-summary-kv">
                  <div>
                    <dt>Всего в журнале</dt>
                    <dd className="mono">{journal.length}</dd>
                  </div>
                  <div>
                    <dt>Отфильтровано</dt>
                    <dd className="mono">{rows.length}</dd>
                  </div>
                  <div>
                    <dt>Первая запись</dt>
                    <dd className="mono">{journal[0]?.time || '—'}</dd>
                  </div>
                  <div>
                    <dt>Последняя запись</dt>
                    <dd className="mono">{journal[journal.length - 1]?.time || '—'}</dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
