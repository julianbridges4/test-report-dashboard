import type { TestStatus } from '@trd/shared';
import { describe, expect, it } from 'vitest';
import { computeTestStats, isFlaky } from './stats.js';

/** Builds newest-first entries from statuses given newest first. */
function entries(statuses: TestStatus[]) {
  return statuses.map((status, i) => ({
    runId: `run-${statuses.length - i}`,
    runCreatedAt: new Date(Date.UTC(2026, 11, statuses.length - i)).toISOString(),
    status,
  }));
}

describe('isFlaky', () => {
  it.each<[string, TestStatus[], boolean]>([
    ['always passing', ['passed', 'passed', 'passed'], false],
    ['always failing', ['failed', 'error', 'failed'], false],
    ['one regression', ['failed', 'failed', 'passed', 'passed'], false],
    ['fixed once', ['passed', 'failed'], false],
    ['fail, pass, fail', ['failed', 'passed', 'failed'], true],
    ['pass, fail, pass, fail', ['failed', 'passed', 'failed', 'passed'], true],
    ['error counts as failing', ['error', 'passed', 'failed'], true],
    ['skips are ignored', ['failed', 'skipped', 'passed', 'skipped', 'failed'], true],
    ['skips do not create flips', ['passed', 'skipped', 'passed', 'skipped'], false],
    ['empty history', [], false],
  ])('%s → %s', (_label, statuses, expected) => {
    expect(isFlaky(statuses)).toBe(expected);
  });
});

describe('computeTestStats', () => {
  it('summarises pass rate, runs seen and last failure', () => {
    const stats = computeTestStats(entries(['failed', 'passed', 'failed', 'passed']));
    expect(stats).toEqual({
      runsSeen: 4,
      passRate: 0.5,
      lastFailure: { runId: 'run-4', at: '2026-12-04T00:00:00.000Z' },
      flaky: true,
    });
  });

  it('leaves skipped entries out of the pass rate', () => {
    expect(computeTestStats(entries(['skipped', 'passed', 'failed'])).passRate).toBe(0.5);
  });

  it('has no pass rate when the test never ran', () => {
    expect(computeTestStats(entries(['skipped', 'skipped'])).passRate).toBeNull();
  });

  it('reports the most recent error as the last failure', () => {
    expect(computeTestStats(entries(['passed', 'error', 'failed'])).lastFailure?.runId).toBe('run-2');
  });

  it('has no last failure for a test that never failed', () => {
    expect(computeTestStats(entries(['passed', 'skipped'])).lastFailure).toBeNull();
  });

  it('counts a run once even if the test appears twice in it', () => {
    const stats = computeTestStats([
      { runId: 'r1', runCreatedAt: '2026-12-01T00:00:00.000Z', status: 'passed' },
      { runId: 'r1', runCreatedAt: '2026-12-01T00:00:00.000Z', status: 'failed' },
    ]);
    expect(stats.runsSeen).toBe(1);
  });

  it('only looks at the 10 most recent entries for flakiness', () => {
    // newest 10 all pass; the flips happened before that window
    const statuses: TestStatus[] = [...Array<TestStatus>(10).fill('passed'), 'failed', 'passed', 'failed'];
    expect(computeTestStats(entries(statuses)).flaky).toBe(false);
  });
});
