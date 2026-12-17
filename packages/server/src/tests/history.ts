import type { TestHistory, TestStatus } from '@trd/shared';
import type { Db } from '../db/client.js';
import { AppError } from '../errors.js';
import { computeTestStats } from './stats.js';

/**
 * One test's results across runs, newest first. Stats cover every run; only
 * `entries` is limited. Throws 404 when no run contains the test.
 */
export async function getTestHistory(db: Db, testKey: string, limit: number): Promise<TestHistory> {
  const rows = await db.testCase.findMany({
    where: { testKey },
    orderBy: [{ run: { createdAt: 'desc' } }, { runId: 'desc' }, { id: 'asc' }],
    select: {
      id: true,
      name: true,
      classname: true,
      status: true,
      durationMs: true,
      failureMessage: true,
      run: { select: { id: true, createdAt: true, label: true } },
    },
  });
  const newest = rows[0];
  if (!newest) throw new AppError(404, 'NOT_FOUND', `No test with key ${testKey} found`);

  const entries = rows.map((row) => ({
    runId: row.run.id,
    runCreatedAt: row.run.createdAt.toISOString(),
    runLabel: row.run.label,
    testCaseId: row.id,
    status: row.status as TestStatus,
    durationMs: row.durationMs,
    failureMessage: row.failureMessage,
  }));

  return {
    testKey,
    name: newest.name,
    classname: newest.classname,
    entries: entries.slice(0, limit),
    stats: computeTestStats(entries),
  };
}
