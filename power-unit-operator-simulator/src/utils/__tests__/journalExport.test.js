// Назначение файла: Тесты экспорта протокола сессии в CSV (UTF-8) и JSON после сценария «Отключение ГЦН-2».
import { buildSessionCsv, buildSessionJson, getExportTypeLabel } from '../journalExport';

describe('journalExport — CSV (UTF-8) и JSON экспорт протокола сессии', () => {
    const rcp2Chronology = [
        { time: '14:00:01', type: 'system', text: 'Тренировка запущена. Подключение к математической модели энергоблока активно.' },
        { time: '14:00:15', type: 'instructor', text: 'Инструктор инициировал воздействие на модель: Отключение ГЦН-2.' },
        { time: '14:00:16', type: 'alarm', text: 'Сигнализация БЩУ: Отключение ГЦН-2' },
        { time: '14:00:25', type: 'student', text: 'Оператор подтвердил сигнал тревоги и снизил уставку мощности.' },
    ];

    const meta = {
        session: { mode: 'Тренировка', difficulty: 'Средняя', elapsed: 95 },
        operator: { name: 'Иванов А.С.', group: 'БЩУ-1' },
        scenario: { id: 'rcp', title: 'Отключение ГЦН-2' },
    };

    test('маппит типы событий в Инструктор, Оператор, Авария, Система', () => {
        expect(getExportTypeLabel('instructor')).toBe('Инструктор');
        expect(getExportTypeLabel('student')).toBe('Оператор');
        expect(getExportTypeLabel('alarm')).toBe('Авария');
        expect(getExportTypeLabel('system')).toBe('Система');
    });

    test('формирует валидный UTF-8 CSV с BOM, таймкодами и полной хронологией сценария «Отключение ГЦН-2»', () => {
        const csv = buildSessionCsv(rcp2Chronology);

        expect(csv.startsWith('\uFEFFВремя;Тип;Событие\r\n')).toBe(true);
        expect(csv).toContain('"14:00:15";"Инструктор";"Инструктор инициировал воздействие на модель: Отключение ГЦН-2."');
        expect(csv).toContain('"14:00:16";"Авария";"Сигнализация БЩУ: Отключение ГЦН-2"');
        expect(csv).toContain('"14:00:25";"Оператор";"Оператор подтвердил сигнал тревоги и снизил уставку мощности."');
    });

    test('формирует валидный JSON с метаданными сессии и всеми событиями сценария «Отключение ГЦН-2»', () => {
        const rawJson = buildSessionJson(rcp2Chronology, meta);
        const parsed = JSON.parse(rawJson);

        expect(parsed.unit).toBe('ВВЭР-1200');
        expect(parsed.scenario.title).toBe('Отключение ГЦН-2');
        expect(parsed.operator.name).toBe('Иванов А.С.');
        expect(parsed.session.elapsedFormatted).toBe('01:35');
        expect(parsed.totalEvents).toBe(4);
        expect(parsed.events.map((e) => e.typeLabel)).toEqual(['Система', 'Инструктор', 'Авария', 'Оператор']);
        expect(parsed.events[2].time).toBe('14:00:16');
        expect(parsed.events[2].text).toContain('Отключение ГЦН-2');
    });
});
