// Types and helpers shared by @trd/server and @trd/web.
// See docs/ai/spec.md for the full API contract.

export const TEST_STATUSES = ['passed', 'failed', 'error', 'skipped'] as const;
export type TestStatus = (typeof TEST_STATUSES)[number];

/** Test counts by status. `tests` is the sum of the other four. */
export type Totals = {
  tests: number;
  passed: number;
  failed: number;
  errors: number;
  skipped: number;
};

/** Identity of a test across runs: `${classname}::${name}`. */
export function testKey(classname: string, name: string): string {
  return `${classname}::${name}`;
}

/** A stored run as returned by POST /api/runs and GET /api/runs. */
export type RunSummary = Totals & {
  id: string;
  /** Upload time, ISO-8601 UTC. */
  createdAt: string;
  label: string | null;
  /** Earliest suite timestamp in the uploaded XML, ISO-8601 UTC. */
  sourceTimestamp: string | null;
  durationMs: number;
  /** passed / (tests - skipped), from 0 to 1; 1 when nothing ran. */
  passRate: number;
  reportCount: number;
};

/** Error body returned by every API endpoint. */
export type ApiError = { error: { code: string; message: string } };

export type HealthResponse = { status: 'ok' };
