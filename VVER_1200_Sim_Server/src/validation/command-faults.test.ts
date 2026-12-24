import test from 'node:test';
import assert from 'node:assert/strict';
import { clampFinite, finiteOrFallback } from '../control/command-sanitizer.js';

test('DEF-SRV-1: clampFinite rejects NaN and non-numeric strings, preserving fallback', () => {
  const prevTarget = 0.85;
  assert.equal(clampFinite('abc', 0.0, 1.0, prevTarget), prevTarget);
  assert.equal(clampFinite(undefined, 0.0, 1.0, prevTarget), prevTarget);
  assert.equal(clampFinite(Number.NaN, 0.0, 1.0, prevTarget), prevTarget);
});

test('DEF-SRV-1: clampFinite rejects Infinity/-Infinity and clamps finite values', () => {
  assert.equal(clampFinite(Number.POSITIVE_INFINITY, 0.2, 1.0, 0.9), 0.9);
  assert.equal(clampFinite(Number.NEGATIVE_INFINITY, 0.0, 2.52, 1.2), 1.2);
  assert.equal(clampFinite(1.5, 0.0, 1.0, 0.5), 1.0);
  assert.equal(clampFinite(-0.3, 0.0, 1.0, 0.5), 0.0);
  assert.equal(clampFinite('0.65', 0.0, 1.0, 0.5), 0.65);
});

test('DEF-SRV-1: finiteOrFallback preserves fallback on non-finite inputs', () => {
  assert.equal(finiteOrFallback('invalid', 12.5), 12.5);
  assert.equal(finiteOrFallback(Number.POSITIVE_INFINITY, 0.0), 0.0);
  assert.equal(finiteOrFallback('-4.2', 0.0), -4.2);
});
