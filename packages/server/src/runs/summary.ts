import type { RunSummary } from '@trd/shared';
import type { Run } from '../generated/prisma/client.js';

/** passed / (tests - skipped); 1 when no test ran. */
export function passRate(run: Pick<Run, 'tests' | 'passed' | 'skipped'>): number {
  const ran = run.tests - run.skipped;
  return ran > 0 ? run.passed / ran : 1;
}

export function toRunSummary(run: Run, reportCount: number): RunSummary {
  return {
    id: run.id,
    createdAt: run.createdAt.toISOString(),
    label: run.label,
    sourceTimestamp: run.sourceTimestamp?.toISOString() ?? null,
    tests: run.tests,
    passed: run.passed,
    failed: run.failed,
    errors: run.errors,
    skipped: run.skipped,
    durationMs: run.durationMs,
    passRate: passRate(run),
    reportCount,
  };
}
