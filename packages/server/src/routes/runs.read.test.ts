import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, postRun, seedRun, type TestApp } from '../test/app.js';
import { contentDisposition } from './runs.js';

const MIXED = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites>
  <testsuite name="LoginTests" hostname="ci-01" timestamp="2026-12-01T10:00:00Z">
    <testcase name="supports SSO" classname="LoginTests"><skipped/></testcase>
    <testcase name="rejects expired session" classname="LoginTests"><failure message="got 200"/></testcase>
    <testcase name="accepts valid credentials" classname="LoginTests"/>
  </testsuite>
  <testsuite name="CheckoutTests">
    <testcase name="applies discount code" classname="CheckoutTests" time="0.5">
      <failure message="expected total 90 but was 100">at CheckoutTests.java:42</failure>
    </testcase>
    <testcase name="charges saved card" classname="CheckoutTests"><error message="NPE"/></testcase>
    <testcase name="adds item" classname="CheckoutTests"/>
    <testcase name="handles 100%_discount" classname="CheckoutTests"/>
  </testsuite>
</testsuites>`;
const SMALL = '<testsuite name="SearchTests"><testcase name="finds items"/></testsuite>';

let t: TestApp;
beforeEach(async () => {
  t = await createTestApp();
});
afterEach(() => t.close());

const get = (url: string) => t.app.inject({ method: 'GET', url });

describe('GET /api/runs', () => {
  it('returns an empty page when nothing was uploaded', async () => {
    const res = await get('/api/runs');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [], total: 0, limit: 20, offset: 0 });
  });

  it('lists runs newest first with their totals', async () => {
    await seedRun(t, SMALL, { label: 'build 1', createdAt: '2026-12-01T00:00:00Z' });
    await seedRun(t, MIXED, { label: 'build 2', createdAt: '2026-12-02T00:00:00Z' });

    const body = (await get('/api/runs')).json();
    expect(body.total).toBe(2);
    expect(body.items.map((r: { label: string }) => r.label)).toEqual(['build 2', 'build 1']);
    expect(body.items[0]).toMatchObject({
      tests: 7,
      passed: 3,
      failed: 2,
      errors: 1,
      skipped: 1,
      passRate: 0.5,
      reportCount: 1,
      createdAt: '2026-12-02T00:00:00.000Z',
    });
  });

  it('paginates with limit and offset', async () => {
    for (let day = 1; day <= 5; day++) {
      await seedRun(t, SMALL, { label: `build ${day}`, createdAt: `2026-12-0${day}T00:00:00Z` });
    }
    const body = (await get('/api/runs?limit=2&offset=2')).json();
    expect(body).toMatchObject({ total: 5, limit: 2, offset: 2 });
    expect(body.items.map((r: { label: string }) => r.label)).toEqual(['build 3', 'build 2']);
  });

  it.each(['limit=0', 'limit=101', 'offset=-1', 'limit=abc'])('rejects %s with 400', async (query) => {
    const res = await get(`/api/runs?${query}`);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/runs/:runId', () => {
  it('returns the run with its suites (by name) and raw reports', async () => {
    const runId = await seedRun(t, MIXED, { label: 'build 2', filename: 'mixed.xml' });

    const res = await get(`/api/runs/${runId}`);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ id: runId, label: 'build 2', tests: 7, reportCount: 1 });
    expect(body.suites).toEqual([
      expect.objectContaining({ name: 'CheckoutTests', tests: 4, passed: 2, failed: 1, errors: 1, hostname: null, timestamp: null }),
      expect.objectContaining({
        name: 'LoginTests',
        tests: 3,
        skipped: 1,
        hostname: 'ci-01',
        timestamp: '2026-12-01T10:00:00.000Z',
      }),
    ]);
    expect(body.reports).toEqual([
      {
        id: expect.any(String),
        filename: 'mixed.xml',
        sizeBytes: Buffer.byteLength(MIXED),
        sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        duplicateOf: null,
      },
    ]);
  });

  describe('duplicate files', () => {
    const duplicates = async (runId: string) =>
      (await get(`/api/runs/${runId}`)).json().reports.map((r: { filename: string; duplicateOf: unknown }) => [r.filename, r.duplicateOf]);

    it('flags a file that an earlier run already holds, pointing at the earliest copy', async () => {
      const first = await seedRun(t, MIXED, { label: 'build 1', createdAt: '2026-12-01T00:00:00.000Z', filename: 'mixed.xml' });
      await seedRun(t, MIXED, { label: 'build 2', createdAt: '2026-12-02T00:00:00.000Z', filename: 'mixed.xml' });
      const third = await seedRun(t, MIXED, { label: 'build 3', createdAt: '2026-12-03T00:00:00.000Z', filename: 'renamed.xml' });

      expect(await duplicates(first)).toEqual([['mixed.xml', null]]);
      expect(await duplicates(third)).toEqual([
        ['renamed.xml', { runId: first, runLabel: 'build 1', runCreatedAt: '2026-12-01T00:00:00.000Z', filename: 'mixed.xml' }],
      ]);
    });

    it('matches by content, not by name, and flags each file on its own', async () => {
      await seedRun(t, SMALL, { label: 'build 1', createdAt: '2026-12-01T00:00:00.000Z', filename: 'results.xml' });
      const res = await postRun(t.app, [
        { filename: 'results.xml', content: MIXED },
        { filename: 'search.xml', content: SMALL },
      ]);
      const second = res.json().id;

      const flagged = await duplicates(second);
      expect(flagged[0]).toEqual(['results.xml', null]);
      expect(flagged[1]).toEqual(['search.xml', expect.objectContaining({ runLabel: 'build 1', filename: 'results.xml' })]);
    });

    it('does not flag an earlier run because of a later upload', async () => {
      const first = await seedRun(t, MIXED, { createdAt: '2026-12-01T00:00:00.000Z' });
      await seedRun(t, MIXED, { createdAt: '2026-12-02T00:00:00.000Z' });
      expect(await duplicates(first)).toEqual([['results.xml', null]]);
    });

    it('breaks a tie in upload time by run id, like the run list', async () => {
      const at = '2026-12-01T00:00:00.000Z';
      const ids = [await seedRun(t, MIXED, { createdAt: at }), await seedRun(t, MIXED, { createdAt: at })].sort();
      expect(await duplicates(ids[0]!)).toEqual([['results.xml', null]]);
      expect((await duplicates(ids[1]!))[0][1]).toMatchObject({ runId: ids[0] });
    });
  });

  it('returns 404 for an unknown run', async () => {
    const res = await get('/api/runs/does-not-exist');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Run does-not-exist not found' } });
  });
});

describe('GET /api/runs/:runId/tests', () => {
  let runId: string;
  beforeEach(async () => {
    runId = await seedRun(t, MIXED);
  });

  const names = (body: { items: Array<{ name: string }> }) => body.items.map((i) => i.name);

  it('lists errors, then failures, then skipped, then passed; each by suite then name', async () => {
    const body = (await get(`/api/runs/${runId}/tests`)).json();
    expect(body).toMatchObject({ total: 7, limit: 100, offset: 0 });
    expect(body.items.map((i: { status: string; suiteName: string; name: string }) => [i.status, i.suiteName, i.name])).toEqual([
      ['error', 'CheckoutTests', 'charges saved card'],
      ['failed', 'CheckoutTests', 'applies discount code'],
      ['failed', 'LoginTests', 'rejects expired session'],
      ['skipped', 'LoginTests', 'supports SSO'],
      ['passed', 'CheckoutTests', 'adds item'],
      ['passed', 'CheckoutTests', 'handles 100%_discount'],
      ['passed', 'LoginTests', 'accepts valid credentials'],
    ]);
  });

  it('returns every field of a test case', async () => {
    const body = (await get(`/api/runs/${runId}/tests?q=discount%20code`)).json();
    expect(body.items).toEqual([
      {
        id: expect.any(String),
        suiteId: expect.any(String),
        suiteName: 'CheckoutTests',
        name: 'applies discount code',
        classname: 'CheckoutTests',
        testKey: 'CheckoutTests::applies discount code',
        status: 'failed',
        durationMs: 500,
        failureMessage: 'expected total 90 but was 100',
        failureType: null,
        failureDetails: 'at CheckoutTests.java:42',
      },
    ]);
  });

  it('filters by one or more statuses', async () => {
    expect(names((await get(`/api/runs/${runId}/tests?status=skipped`)).json())).toEqual(['supports SSO']);
    const body = (await get(`/api/runs/${runId}/tests?status=failed,error`)).json();
    expect(body.total).toBe(3);
    expect(body.items.every((i: { failureMessage: string | null }) => i.failureMessage !== null)).toBe(true);
  });

  it.each(['status=broken', 'status=failed,', 'status=FAILED', 'limit=501'])('rejects %s with 400', async (query) => {
    const res = await get(`/api/runs/${runId}/tests?${query}`);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('filters by suite', async () => {
    const detail = (await get(`/api/runs/${runId}`)).json();
    const login = detail.suites.find((s: { name: string }) => s.name === 'LoginTests');
    const body = (await get(`/api/runs/${runId}/tests?suiteId=${login.id}`)).json();
    expect(body.total).toBe(3);
    expect(body.items.every((i: { suiteName: string }) => i.suiteName === 'LoginTests')).toBe(true);
  });

  it('searches name and classname case-insensitively', async () => {
    expect(names((await get(`/api/runs/${runId}/tests?q=DISCOUNT`)).json())).toEqual([
      'applies discount code',
      'handles 100%_discount',
    ]);
    expect((await get(`/api/runs/${runId}/tests?q=logintests`)).json().total).toBe(3);
  });

  it('treats % and _ in the search literally', async () => {
    expect(names((await get(`/api/runs/${runId}/tests?q=${encodeURIComponent('%_')}`)).json())).toEqual([
      'handles 100%_discount',
    ]);
    expect((await get(`/api/runs/${runId}/tests?q=${encodeURIComponent('_')}`)).json().total).toBe(1);
  });

  it('combines filters and paginates', async () => {
    const body = (await get(`/api/runs/${runId}/tests?status=passed&q=a&limit=2&offset=1`)).json();
    expect(body).toMatchObject({ total: 3, limit: 2, offset: 1 });
    expect(names(body)).toEqual(['handles 100%_discount', 'accepts valid credentials']);
  });

  it('returns 404 for an unknown run', async () => {
    const res = await get('/api/runs/does-not-exist/tests');
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });
});

describe('GET /api/runs/:runId/raw', () => {
  it('lists the raw reports of a run', async () => {
    const runId = await seedRun(t, SMALL, { filename: 'search.xml' });
    const body = (await get(`/api/runs/${runId}/raw`)).json();
    expect(body.items).toEqual([expect.objectContaining({ filename: 'search.xml', sizeBytes: Buffer.byteLength(SMALL) })]);
  });

  it('returns the original XML byte-for-byte as an attachment', async () => {
    const xml = `\uFEFF${MIXED}\n<!-- café ✓ -->\r\n`;
    const runId = await seedRun(t, xml, { filename: 'mixed.xml' });
    const [report] = (await get(`/api/runs/${runId}/raw`)).json().items;

    const res = await get(`/api/runs/${runId}/raw?reportId=${report.id}`);

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/xml; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(`attachment; filename="mixed.xml"; filename*=UTF-8''mixed.xml`);
    expect(res.rawPayload.equals(Buffer.from(xml, 'utf8'))).toBe(true);
  });

  it('returns 404 for a report of another run', async () => {
    const runA = await seedRun(t, SMALL);
    const runB = await seedRun(t, SMALL);
    const [reportOfB] = (await get(`/api/runs/${runB}/raw`)).json().items;

    const res = await get(`/api/runs/${runA}/raw?reportId=${reportOfB.id}`);
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it.each([
    ['an unknown run', '/api/runs/nope/raw'],
    ['an unknown report', '/api/runs/RUN/raw?reportId=nope'],
  ])('returns 404 for %s', async (_label, url) => {
    const runId = await seedRun(t, SMALL);
    const res = await get(url.replace('RUN', runId));
    expect(res.statusCode).toBe(404);
  });
});

describe('contentDisposition', () => {
  it('keeps plain ASCII names', () => {
    expect(contentDisposition('results.xml')).toBe(`attachment; filename="results.xml"; filename*=UTF-8''results.xml`);
  });

  it('adds an ASCII fallback and an encoded UTF-8 name for other characters', () => {
    expect(contentDisposition('résumé "final".xml')).toBe(
      `attachment; filename="r_sum_ _final_.xml"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%22final%22.xml`,
    );
  });

  it("encodes characters RFC 5987 does not allow, such as ' ( ) *", () => {
    expect(contentDisposition("it's (1)*.xml")).toContain(`filename*=UTF-8''it%27s%20%281%29%2A.xml`);
  });
});
