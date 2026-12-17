import { vi } from 'vitest';
import * as client from '../api/client';

/**
 * Typed handles on the mocked API functions. Each test file must call
 * `vi.mock('../api/client', ...)` (see pages tests) before using these.
 */
export const api = {
  listRuns: vi.mocked(client.listRuns),
  getRun: vi.mocked(client.getRun),
  listTests: vi.mocked(client.listTests),
  getTestHistory: vi.mocked(client.getTestHistory),
  uploadRun: vi.mocked(client.uploadRun),
};
