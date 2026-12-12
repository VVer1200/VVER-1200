// Назначение файла: Формирование и выгрузка протокола учебной сессии в форматах CSV (UTF-8) и JSON.
import { formatTime } from './formatters.js';

export const EXPORT_TYPE_LABELS = {
    instructor: 'Инструктор',
    student: 'Оператор',
    alarm: 'Авария',
    system: 'Система',
};

export function getExportTypeLabel(type) {
    return EXPORT_TYPE_LABELS[type] || String(type || 'Система');
}

function escapeCsvCell(value) {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function buildSessionCsv(entries = []) {
    const header = 'Время;Тип;Событие';
    const rows = entries.map((entry) => [
        entry.time || '',
        getExportTypeLabel(entry.type),
        entry.text || '',
    ].map(escapeCsvCell).join(';'));
    return `\uFEFF${[header, ...rows].join('\r\n')}\r\n`;
}

export function buildSessionJson(entries = [], { session = {}, operator = {}, scenario = {} } = {}) {
    const payload = {
        exportedAt: new Date().toISOString(),
        unit: 'ВВЭР-1200',
        session: {
            mode: session.mode || 'Тренировка',
            difficulty: session.difficulty || 'Средняя',
            elapsedSec: Number(session.elapsed) || 0,
            elapsedFormatted: formatTime(Number(session.elapsed) || 0),
        },
        operator: {
            name: operator.name || '',
            group: operator.group || '',
        },
        scenario: {
            id: scenario.id || '',
            title: scenario.title || scenario.short || '',
        },
        totalEvents: entries.length,
        events: entries.map((entry, idx) => ({
            index: idx + 1,
            time: entry.time || '',
            type: entry.type || 'system',
            typeLabel: getExportTypeLabel(entry.type),
            text: entry.text || '',
        })),
    };
    return JSON.stringify(payload, null, 2);
}

export function downloadTextFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
