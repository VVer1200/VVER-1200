/**
 * Преобразует входное значение управляющей команды в конечное число в заданном диапазоне [min, max].
 * При получении NaN, Infinity или нечисловой строки сохраняет предыдущее допустимое значение (fallback).
 */
export function clampFinite(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, num));
}

/**
 * Преобразует входное значение управляющей команды в конечное число без жёсткого диапазона,
 * сохраняя fallback при NaN, Infinity или некорректном типе.
 */
export function finiteOrFallback(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}
