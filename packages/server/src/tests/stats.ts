import type { TestHistory, TestStatus } from '@trd/shared';

export const FLAKY_WINDOW = 10;

type Entry = { runId: string; runCreatedAt: string; status: TestStatus };

/**
 * History statistics for one test. `entries` must be newest first.
 * Pure function, see docs/ai/spec.md (GET /api/tests/history).
 */
export function computeTestStats(entries: Entry[]): TestHistory['stats'] {
  const ran = entries.filter((e) => e.status !== 'skipped');
  const passed = ran.filter((e) => e.status === 'passed').length;
  const lastFailure = entries.find((e) => e.status === 'failed' || e.status === 'error');

  return {
    runsSeen: new Set(entries.map((e) => e.runId)).size,
    passRate: ran.length > 0 ? passed / ran.length : null,
    lastFailure: lastFailure ? { runId: lastFailure.runId, at: lastFailure.runCreatedAt } : null,
    flaky: isFlaky(entries.slice(0, FLAKY_WINDOW).map((e) => e.status)),
  };
}

/** True when the outcome flips between passing and failing at least twice (skips ignored). */
export function isFlaky(statuses: TestStatus[]): boolean {
  const outcomes = statuses.filter((s) => s !== 'skipped').map((s) => s === 'passed');
  let flips = 0;
  for (let i = 1; i < outcomes.length; i++) if (outcomes[i] !== outcomes[i - 1]) flips++;
  return flips >= 2;
}
