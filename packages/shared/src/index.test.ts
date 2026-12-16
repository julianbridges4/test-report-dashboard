import { describe, expect, it } from 'vitest';
import { TEST_STATUSES, testKey } from './index.js';

describe('testKey', () => {
  it('joins classname and name with ::', () => {
    expect(testKey('LoginTests', 'rejects expired session')).toBe(
      'LoginTests::rejects expired session',
    );
  });
});

describe('TEST_STATUSES', () => {
  it('lists the four statuses from the spec', () => {
    expect(TEST_STATUSES).toEqual(['passed', 'failed', 'error', 'skipped']);
  });
});
