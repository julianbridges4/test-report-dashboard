import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testKey } from '@trd/shared';
import type { Db } from './client.js';
import { createTestDb } from '../test/db.js';

let db: Db;
let cleanup: () => Promise<void>;

beforeEach(() => {
  ({ db, cleanup } = createTestDb());
});
afterEach(() => cleanup());

/** Stores a run with one report, one suite and the given test cases. */
async function createRun(cases: Array<{ name: string; status: string }>) {
  const run = await db.run.create({
    data: {
      label: 'build 1',
      tests: cases.length,
      passed: cases.filter((c) => c.status === 'passed').length,
      failed: cases.filter((c) => c.status === 'failed').length,
      errors: 0,
      skipped: 0,
      durationMs: 1500,
      reports: {
        create: {
          filename: 'results.xml',
          contentType: 'application/xml',
          sizeBytes: 42,
          sha256: 'abc',
          xml: '<testsuites/>',
        },
      },
    },
    include: { reports: true },
  });
  const suite = await db.suite.create({
    data: {
      runId: run.id,
      reportId: run.reports[0]!.id,
      name: 'LoginTests',
      tests: cases.length,
      passed: 0,
      failed: 0,
      errors: 0,
      skipped: 0,
      durationMs: 1500,
    },
  });
  await db.testCase.createMany({
    data: cases.map((c) => ({
      runId: run.id,
      suiteId: suite.id,
      name: c.name,
      classname: 'LoginTests',
      testKey: testKey('LoginTests', c.name),
      status: c.status,
      durationMs: 10,
      failureMessage: c.status === 'failed' ? 'boom' : null,
    })),
  });
  return run;
}

describe('database schema', () => {
  it('stores a run with its raw report, suites and test cases', async () => {
    const run = await createRun([
      { name: 'accepts valid credentials', status: 'passed' },
      { name: 'rejects expired session', status: 'failed' },
    ]);

    const stored = await db.run.findUniqueOrThrow({
      where: { id: run.id },
      include: { reports: true, suites: { include: { testCases: true } } },
    });

    expect(stored.label).toBe('build 1');
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.reports[0]?.xml).toBe('<testsuites/>');
    expect(stored.suites[0]?.testCases.map((t) => t.testKey).sort()).toEqual([
      'LoginTests::accepts valid credentials',
      'LoginTests::rejects expired session',
    ]);
  });

  it('finds a test across runs by testKey', async () => {
    await createRun([{ name: 'rejects expired session', status: 'passed' }]);
    await createRun([{ name: 'rejects expired session', status: 'failed' }]);

    const history = await db.testCase.findMany({
      where: { testKey: 'LoginTests::rejects expired session' },
      select: { status: true },
    });
    expect(history.map((h) => h.status).sort()).toEqual(['failed', 'passed']);
  });

  it('refuses to delete a run that still has stored results (append-only history)', async () => {
    const run = await createRun([{ name: 'accepts valid credentials', status: 'passed' }]);
    await expect(db.run.delete({ where: { id: run.id } })).rejects.toThrow();
    expect(await db.run.count()).toBe(1);
  });
});
