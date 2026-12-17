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

/** Error body returned by every API endpoint. */
export type ApiError = { error: { code: string; message: string } };

export type HealthResponse = { status: 'ok' };
