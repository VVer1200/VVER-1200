// Назначение файла: Инструмент исследования хронологии событий с интерактивным timeline и таблицей.
import React, { useMemo, useState } from 'react';
import JournalTimeline from '../components/JournalTimeline';
import UiIcon from '../components/UiIcon';
import { formatTime, typeLabel } from '../utils/formatters';

const FILTERS = [
  ['all', 'Все события'],
  ['student', 'Оператор'],
  ['instructor', 'Инструктор'],
  ['alarm', 'Сигнализация'],
  ['system', 'Система']
];

const DOT_CLASS = {
  student: 'ok',
  instructor: 'connecting',
  alarm: 'danger',
  system: 'disconnected'
};

export default function JournalPage({ journal = [], session = {}, operator = {}, scenario = {} }) {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [reverse, setReverse] = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(null);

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
  const selectedEvent = selectedIdx !== null ? rows[selectedIdx] : null;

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

  return (
    <div className="journal-workbench">
      {/* Открытая контекстная шапка журнала */}
      <header className="journal-context-bar">
        <div className="journal-context-main">
          <h2>{`${session.mode || 'Сессия'}: журнал действий`}</h2>
          <div className="journal-context-meta">
            <span>
              Оператор: <strong>{operator.name || '—'}</strong>
            </span>
            <span>
              Сценарий: <strong>{scenario.title || '—'}</strong>
            </span>
            <span>
              Время: <strong className="mono">{formatTime(session.elapsed || 0)}</strong>
            </span>
            <span>
              Сигнализаций: <strong className="mono">{counts.alarm}</strong>
            </span>
          </div>
        </div>
        <button type="button" className="btn btn-secondary" onClick={exportCsv}>
          <UiIcon name="download" size={16} />
          Экспорт CSV
        </button>
      </header>

      {/* Главный визуальный объект: полноширинная интерактивная временная шкала */}
      <section className="journal-timeline-band">
        <JournalTimeline rows={rows} selectedIdx={selectedIdx} onSelect={setSelectedIdx} />
      </section>

      {/* Открытые фильтры и поиск + таблица событий */}
      <section className="journal-table-region">
        <div className="journal-controls-row">
          <div className="underline-tabs" role="group" aria-label="Фильтр по источнику события">
            {FILTERS.map(([id, label]) => (
              <button
                type="button"
                key={id}
                className={`underline-tab ${filter === id ? 'selected' : ''}`}
                onClick={() => {
                  setFilter(id);
                  setSelectedIdx(null);
                }}
              >
                {label}
                <span className="segmented-count" aria-hidden="true">
                  {counts[id]}
                </span>
              </button>
            ))}
          </div>

          <div className="journal-search-group">
            <label className="search-field">
              <UiIcon name="search" size={16} />
              <input
                type="search"
                className="input"
                placeholder="Поиск по журналу..."
                aria-label="Поиск по событиям журнала"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIdx(null);
                }}
              />
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setReverse((v) => !v);
                setSelectedIdx(null);
              }}
            >
              <UiIcon name="filter" size={15} />
              {reverse ? 'Сначала новые' : 'Сначала старые'}
            </button>
          </div>
        </div>

        <div className="journal-table-surface">
          {rows.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: '116px' }}>Время</th>
                    <th style={{ width: '220px' }}>Категория</th>
                    <th>Описание события</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((ev, idx) => (
                    <tr
                      key={`${ev.time}-${idx}`}
                      className={`clickable ${selectedIdx === idx ? 'selected' : ''}`}
                      onClick={() => setSelectedIdx(selectedIdx === idx ? null : idx)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedIdx(selectedIdx === idx ? null : idx);
                        }
                      }}
                    >
                      <td className="mono" style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                        {ev.time}
                      </td>
                      <td>
                        <span className="journal-type-cell">
                          <span
                            className={`status-dot ${DOT_CLASS[ev.type] || 'neutral'}`}
                            style={
                              ev.type === 'instructor'
                                ? { backgroundColor: 'var(--accent)' }
                                : ev.type === 'system'
                                  ? { backgroundColor: 'var(--status-neutral)' }
                                  : undefined
                            }
                          />
                          {typeLabel(ev.type)}
                        </span>
                      </td>
                      <td>{ev.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">Событий по заданным условиям фильтрации не найдено.</div>
          )}

          {selectedEvent && (
            <div className="journal-detail-drawer" role="region" aria-label="Детали выбранного события">
              <div className="journal-detail-copy">
                <small>
                  Запись #{selectedIdx + 1} · {selectedEvent.time} · {typeLabel(selectedEvent.type)}
                </small>
                <p>{selectedEvent.text}</p>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setSelectedIdx(null)}
                aria-label="Скрыть подробности события"
              >
                <UiIcon name="x" size={16} />
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
