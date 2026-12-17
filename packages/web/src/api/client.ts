import type {
  ApiError,
  Page,
  RunDetail,
  RunSummary,
  TestCaseDto,
  TestHistory,
  TestStatus,
} from '@trd/shared';

/** An API call that returned an error response (or failed to connect). */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiRequestError(0, 'NETWORK_ERROR', 'Could not reach the server. Check that it is running.');
  }
  if (!res.ok) {
    let code = 'HTTP_ERROR';
    let message = `Request failed with status ${res.status}`;
    try {
      const body = (await res.json()) as Partial<ApiError>;
      if (body.error) ({ code, message } = body.error);
    } catch {
      // not a JSON error body; keep the generic message
    }
    throw new ApiRequestError(res.status, code, message);
  }
  return (await res.json()) as T;
}

function withQuery(path: string, params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

export function listRuns(
  { limit, offset = 0 }: { limit: number; offset?: number },
  signal?: AbortSignal,
): Promise<Page<RunSummary>> {
  return request(withQuery('/api/runs', { limit, offset }), { signal });
}

export function getRun(runId: string, signal?: AbortSignal): Promise<RunDetail> {
  return request(`/api/runs/${encodeURIComponent(runId)}`, { signal });
}

export type TestFilters = {
  statuses?: TestStatus[];
  suiteId?: string;
  q?: string;
  limit: number;
  offset?: number;
};

export function listTests(runId: string, filters: TestFilters, signal?: AbortSignal): Promise<Page<TestCaseDto>> {
  return request(
    withQuery(`/api/runs/${encodeURIComponent(runId)}/tests`, {
      status: filters.statuses?.join(','),
      suiteId: filters.suiteId,
      q: filters.q,
      limit: filters.limit,
      offset: filters.offset ?? 0,
    }),
    { signal },
  );
}

export function getTestHistory(testKey: string, limit = 50, signal?: AbortSignal): Promise<TestHistory> {
  return request(withQuery('/api/tests/history', { testKey, limit }), { signal });
}

export function uploadRun(files: File[], label: string): Promise<RunSummary> {
  const form = new FormData();
  if (label.trim()) form.append('label', label.trim());
  for (const file of files) form.append('files', file, file.name);
  return request('/api/runs', { method: 'POST', body: form });
}

/** Download URL of one uploaded file. */
export function rawReportUrl(runId: string, reportId: string): string {
  return withQuery(`/api/runs/${encodeURIComponent(runId)}/raw`, { reportId });
}
