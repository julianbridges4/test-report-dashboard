import { describe, expect, it } from 'vitest';
import { formatBytes, formatDuration, formatPercent, runTitle } from './format';

describe('formatDuration', () => {
  it.each([
    [0, '0 ms'],
    [250, '250 ms'],
    [1000, '1 s'],
    [1500, '1.5 s'],
    [12_400, '12 s'],
    [60_000, '1 min'],
    [125_000, '2 min 5 s'],
    [3_600_000, '1 h'],
    [3_780_000, '1 h 3 min'],
  ])('%d ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe('formatPercent', () => {
  it.each([
    [0, '0%'],
    [1, '100%'],
    [6 / 9, '67%'],
    [0.999, '99%'],
    [0.001, '1%'],
  ])('%f → %s', (rate, text) => {
    expect(formatPercent(rate)).toBe(text);
  });

  it('shows a dash when there is no rate', () => {
    expect(formatPercent(null)).toBe('—');
  });
});

describe('formatBytes', () => {
  it.each([
    [512, '512 B'],
    [2048, '2.0 KB'],
    [5 * 1024 * 1024, '5.0 MB'],
  ])('%d → %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });
});

describe('runTitle', () => {
  it('uses the label when there is one', () => {
    expect(runTitle({ label: 'nightly #42', createdAt: '2026-12-01T00:00:00Z' })).toBe('nightly #42');
  });

  it('falls back to the upload time', () => {
    expect(runTitle({ label: null, createdAt: '2026-12-01T00:00:00Z' })).toMatch(/^Run of .*2026/);
  });
});
