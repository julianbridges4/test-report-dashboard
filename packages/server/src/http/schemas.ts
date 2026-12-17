// JSON schemas for responses. They validate output and feed OpenAPI.

const totals = {
  tests: { type: 'integer' },
  passed: { type: 'integer' },
  failed: { type: 'integer' },
  errors: { type: 'integer' },
  skipped: { type: 'integer' },
} as const;

export const errorSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message'],
      properties: { code: { type: 'string' }, message: { type: 'string' } },
    },
  },
} as const;

export const runSummarySchema = {
  type: 'object',
  required: [
    'id', 'createdAt', 'label', 'sourceTimestamp', 'durationMs', 'passRate', 'reportCount',
    ...Object.keys(totals),
  ],
  properties: {
    id: { type: 'string' },
    createdAt: { type: 'string', format: 'date-time' },
    label: { type: ['string', 'null'] },
    sourceTimestamp: { type: ['string', 'null'], format: 'date-time' },
    durationMs: { type: 'integer' },
    passRate: { type: 'number', minimum: 0, maximum: 1 },
    reportCount: { type: 'integer' },
    ...totals,
  },
} as const;
