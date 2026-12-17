import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, getTestHistory, listRuns, listTests, rawReportUrl, uploadRun } from './client';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('api client', () => {
  it('requests the run list with paging parameters', async () => {
    fetchMock.mockResolvedValue(json({ items: [], total: 0, limit: 20, offset: 40 }));
    await listRuns({ limit: 20, offset: 40 });
    expect(fetchMock).toHaveBeenCalledWith('/api/runs?limit=20&offset=40', expect.anything());
  });

  it('builds test filters into the query string', async () => {
    fetchMock.mockResolvedValue(json({ items: [], total: 0, limit: 50, offset: 0 }));
    await listTests('run 1', { statuses: ['failed', 'error'], suiteId: 's1', q: 'discount code', limit: 50 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      '/api/runs/run%201/tests?status=failed%2Cerror&suiteId=s1&q=discount+code&limit=50&offset=0',
    );
  });

  it('leaves out empty filters', async () => {
    fetchMock.mockResolvedValue(json({ items: [], total: 0, limit: 50, offset: 0 }));
    await listTests('r1', { statuses: [], q: '', limit: 50 });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/runs/r1/tests?limit=50&offset=0');
  });

  it('encodes the test key', async () => {
    fetchMock.mockResolvedValue(json({}));
    await getTestHistory('LoginTests::rejects expired session');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/tests/history?testKey=LoginTests%3A%3Arejects+expired+session&limit=50');
  });

  it('uploads files and a trimmed label as multipart form data', async () => {
    fetchMock.mockResolvedValue(json({ id: 'r1' }, 201));
    const file = new File(['<testsuite/>'], 'results.xml', { type: 'application/xml' });

    await uploadRun([file], '  nightly ');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/runs');
    expect(init?.method).toBe('POST');
    const form = init?.body as FormData;
    expect(form.get('label')).toBe('nightly');
    expect((form.getAll('files')[0] as File).name).toBe('results.xml');
  });

  it('turns API error bodies into ApiRequestError', async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: 'MALFORMED_XML', message: 'broken.xml is not well-formed XML' } }, 400),
    );
    const error = await listRuns({ limit: 20 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 400, code: 'MALFORMED_XML', message: 'broken.xml is not well-formed XML' });
  });

  it('reports non-JSON errors with the status code', async () => {
    fetchMock.mockResolvedValue(new Response('Bad gateway', { status: 502 }));
    await expect(listRuns({ limit: 20 })).rejects.toMatchObject({ status: 502, code: 'HTTP_ERROR' });
  });

  it('reports network failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(listRuns({ limit: 20 })).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('builds raw report download URLs', () => {
    expect(rawReportUrl('r1', 'rep 1')).toBe('/api/runs/r1/raw?reportId=rep+1');
  });
});
