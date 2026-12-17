import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, seedRun, type TestApp } from '../test/app.js';

/** A LoginTests report where "rejects expired session" has the given status. */
function loginRun(status: 'passed' | 'failed' | 'skipped' | 'error', durationSeconds = 0.1): string {
  const child = {
    passed: '',
    failed: '<failure message="session still valid"/>',
    error: '<error message="boom"/>',
    skipped: '<skipped/>',
  }[status];
  return `<testsuite name="LoginTests">
    <testcase name="rejects expired session" classname="LoginTests" time="${durationSeconds}">${child}</testcase>
    <testcase name="accepts valid credentials" classname="LoginTests"/>
  </testsuite>`;
}

const KEY = 'LoginTests::rejects expired session';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

const history = (query: string) => t.app.inject({ method: 'GET', url: `/api/tests/history?${query}` });
const forKey = (key: string, extra = '') => history(`testKey=${encodeURIComponent(key)}${extra}`);

describe('GET /api/tests/history', () => {
  let runIds: string[];
  beforeEach(async () => {
    runIds = [];
    const statuses = ['passed', 'failed', 'passed', 'failed'] as const;
    for (const [i, status] of statuses.entries()) {
      runIds.push(
        await seedRun(t, loginRun(status, i + 1), { label: `run ${i + 1}`, createdAt: `2026-12-0${i + 1}T00:00:00Z` }),
      );
    }
  });

  it('returns the test across runs, newest first', async () => {
    const res = await forKey(KEY);

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ testKey: KEY, name: 'rejects expired session', classname: 'LoginTests' });
    expect(body.entries.map((e: { runLabel: string; status: string }) => [e.runLabel, e.status])).toEqual([
      ['run 4', 'failed'],
      ['run 3', 'passed'],
      ['run 2', 'failed'],
      ['run 1', 'passed'],
    ]);
    expect(body.entries[0]).toEqual({
      runId: runIds[3],
      runCreatedAt: '2026-12-04T00:00:00.000Z',
      runLabel: 'run 4',
      testCaseId: expect.any(String),
      status: 'failed',
      durationMs: 4000,
      failureMessage: 'session still valid',
    });
  });

  it('summarises pass rate, last failure and flakiness', async () => {
    expect((await forKey(KEY)).json().stats).toEqual({
      runsSeen: 4,
      passRate: 0.5,
      lastFailure: { runId: runIds[3], at: '2026-12-04T00:00:00.000Z' },
      flaky: true,
    });
  });

  it('does not flag a consistently passing test', async () => {
    const { stats } = (await forKey('LoginTests::accepts valid credentials')).json();
    expect(stats).toMatchObject({ runsSeen: 4, passRate: 1, lastFailure: null, flaky: false });
  });

  it('leaves out runs that do not contain the test', async () => {
    await seedRun(t, '<testsuite name="SearchTests"><testcase name="finds items"/></testsuite>');
    const body = (await forKey(KEY)).json();
    expect(body.entries).toHaveLength(4);
    expect(body.stats.runsSeen).toBe(4);
  });

  it('limits the entries but computes stats over the whole history', async () => {
    const body = (await forKey(KEY, '&limit=2')).json();
    expect(body.entries.map((e: { runLabel: string }) => e.runLabel)).toEqual(['run 4', 'run 3']);
    expect(body.stats.runsSeen).toBe(4);
  });

  it('returns 404 for an unknown test', async () => {
    const res = await forKey('No::such');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'No test with key No::such found' } });
  });

  it.each(['', 'testKey=', `testKey=x&limit=0`, `testKey=x&limit=501`])('rejects "%s" with 400', async (query) => {
    const res = await history(query);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });
});
