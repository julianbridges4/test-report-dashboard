import { describe, expect, it } from 'vitest';
import { passRate, toRunSummary } from './summary.js';

describe('passRate', () => {
  it('leaves skipped tests out of the denominator', () => {
    expect(passRate({ tests: 10, passed: 6, skipped: 1 })).toBeCloseTo(6 / 9);
  });

  it('is 1 when no test ran', () => {
    expect(passRate({ tests: 0, passed: 0, skipped: 0 })).toBe(1);
    expect(passRate({ tests: 3, passed: 0, skipped: 3 })).toBe(1);
  });

  it('is 0 when nothing passed', () => {
    expect(passRate({ tests: 2, passed: 0, skipped: 0 })).toBe(0);
  });
});

describe('toRunSummary', () => {
  it('serializes dates as ISO strings and adds derived fields', () => {
    const summary = toRunSummary(
      {
        id: 'r1',
        createdAt: new Date('2026-12-16T08:00:00Z'),
        label: null,
        sourceTimestamp: null,
        tests: 4,
        passed: 2,
        failed: 2,
        errors: 0,
        skipped: 0,
        durationMs: 1200,
      },
      2,
    );
    expect(summary).toEqual({
      id: 'r1',
      createdAt: '2026-12-16T08:00:00.000Z',
      label: null,
      sourceTimestamp: null,
      tests: 4,
      passed: 2,
      failed: 2,
      errors: 0,
      skipped: 0,
      durationMs: 1200,
      passRate: 0.5,
      reportCount: 2,
    });
  });
});
