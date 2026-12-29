// Назначение файла: Диалоговое окно двухшагового подтверждения команды аварийной защиты АЗ-1.
import React, { useState, useEffect, useRef } from 'react';
import UiIcon from './UiIcon';

/**
 * @file AZConfirmModal.jsx
 * @module AZConfirmModal
 * @description Диалоговое окно подтверждения аварийной защиты реактора (АЗ-1).
 *
 * КОНТРАКТ МОДУЛЯ (Public Interface):
 * @param {Object} props
 * @param {boolean} props.isOpen - Флаг отображения окна
 * @param {function} props.onConfirm - Функция обратного вызова при подтверждении аварийного останова
 * @param {function} props.onCancel - Функция обратного вызова при отмене действия оператором
 * @param {number} [props.timeoutSeconds=10] - Таймаут автоматической отмены диалога (сек)
 */
export const AZConfirmModal = ({ isOpen, onConfirm, onCancel, timeoutSeconds = 10 }) => {
  const [secondsLeft, setSecondsLeft] = useState(timeoutSeconds);
  const [isArmed, setIsArmed] = useState(false);

  const onCancelRef = useRef(onCancel);
  const hasAutoCancelledRef = useRef(false);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!isOpen) {
      setSecondsLeft(timeoutSeconds);
      setIsArmed(false);
      hasAutoCancelledRef.current = false;
      return undefined;
    }

    hasAutoCancelledRef.current = false;
    setSecondsLeft(timeoutSeconds);

    const intervalId = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, [isOpen, timeoutSeconds]);

  useEffect(() => {
    if (!isOpen || secondsLeft > 0 || hasAutoCancelledRef.current) {
      return;
    }
    hasAutoCancelledRef.current = true;
    if (typeof onCancelRef.current === 'function') {
      onCancelRef.current();
    }
  }, [isOpen, secondsLeft]);

  if (!isOpen) {
    return null;
  }

  const handleConfirm = () => {
    if (typeof onConfirm === 'function') {
      onConfirm({
        action: 'SCRAM_MANUAL',
        timestamp: Date.now(),
        rodGroup: 'ALL_SUZ'
      });
    }
  };

  const handleCancel = () => {
    if (typeof onCancelRef.current === 'function') {
      onCancelRef.current();
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal-card modal-card-danger"
        role="dialog"
        aria-modal="true"
        aria-labelledby="az-confirm-title"
      >
        <div className="modal-header">
          <div className="modal-header-title">
            <UiIcon name="alert" size={18} style={{ color: 'var(--status-danger)' }} />
            <h2 id="az-confirm-title" style={{ color: 'var(--status-danger)' }}>
              ПОДТВЕРЖДЕНИЕ СБРОСА АЗ-1
            </h2>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={handleCancel}
            aria-label="Закрыть окно подтверждения"
          >
            <UiIcon name="x" size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Вы инициируете экстренный аварийный останов энергоблока ВВЭР-1200. Все поглощающие
            стержни СУЗ будут сброшены в активную зону под действием силы тяжести.
          </p>

          <div className="az-countdown-box">
            <span>Автоматическая отмена команды</span>
            <b>{secondsLeft} сек.</b>
          </div>

          <label className="az-arm-label">
            <input
              type="checkbox"
              checked={isArmed}
              onChange={(e) => setIsArmed(e.target.checked)}
            />
            <span>Подтверждаю осознанность аварийного воздействия</span>
          </label>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={handleCancel}>
            Отмена (Esc)
          </button>
          <button
            type="button"
            className="btn btn-danger-solid"
            disabled={!isArmed}
            onClick={handleConfirm}
          >
            СБРОСИТЬ АЗ-1
          </button>
        </div>
      </div>
    </div>
  );
};

export default AZConfirmModal;
