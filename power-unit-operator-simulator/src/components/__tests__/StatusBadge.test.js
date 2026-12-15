// Назначение файла: Автоматические тесты для проверки соответствующего компонента или страницы.
import React from 'react';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../StatusBadge';
describe('StatusBadge component', () => {
    test('renders children text correctly', () => {
        render(<StatusBadge>Активен</StatusBadge>);
        expect(screen.getByText('Активен')).toBeInTheDocument();
    });
    test('applies default status-badge normal class', () => {
        render(<StatusBadge>Норма</StatusBadge>);
        const badge = screen.getByText('Норма');
        expect(badge).toHaveClass('status-badge', 'normal');
    });
    test('applies warning and danger classes correctly', () => {
        render(<StatusBadge type="warning">Внимание</StatusBadge>);
        expect(screen.getByText('Внимание')).toHaveClass('status-badge', 'warning');
        render(<StatusBadge type="danger">Авария</StatusBadge>);
        expect(screen.getByText('Авария')).toHaveClass('status-badge', 'danger');
    });
});

