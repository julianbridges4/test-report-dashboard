// JSON schemas for requests and responses. They validate input, shape output
// (unknown properties are dropped) and feed the OpenAPI document.
import { TEST_STATUSES } from '@trd/shared';

const totalsProperties = {
  tests: { type: 'integer' },
  passed: { type: 'integer' },
  failed: { type: 'integer' },
  errors: { type: 'integer' },
  skipped: { type: 'integer' },
} as const;
const totalsRequired = Object.keys(totalsProperties);

const nullableString = { type: ['string', 'null'] } as const;
const nullableDateTime = { type: ['string', 'null'], format: 'date-time' } as const;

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
  required: ['id', 'createdAt', 'label', 'sourceTimestamp', 'durationMs', 'passRate', 'reportCount', ...totalsRequired],
  properties: {
    id: { type: 'string' },
    createdAt: { type: 'string', format: 'date-time' },
    label: nullableString,
    sourceTimestamp: nullableDateTime,
    durationMs: { type: 'integer' },
    passRate: { type: 'number', minimum: 0, maximum: 1 },
    reportCount: { type: 'integer' },
    ...totalsProperties,
  },
} as const;

const suiteSummarySchema = {
  type: 'object',
  required: ['id', 'name', 'timestamp', 'hostname', 'durationMs', ...totalsRequired],
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    timestamp: nullableDateTime,
    hostname: nullableString,
    durationMs: { type: 'integer' },
    ...totalsProperties,
  },
} as const;

export const rawReportMetaSchema = {
  type: 'object',
  required: ['id', 'filename', 'sizeBytes', 'sha256'],
  properties: {
    id: { type: 'string' },
    filename: { type: 'string' },
    sizeBytes: { type: 'integer' },
    sha256: { type: 'string' },
  },
} as const;

const duplicateOfSchema = {
  type: 'object',
  required: ['runId', 'runLabel', 'runCreatedAt', 'filename'],
  properties: {
    runId: { type: 'string' },
    runLabel: nullableString,
    runCreatedAt: { type: 'string', format: 'date-time' },
    filename: { type: 'string' },
  },
} as const;

const runReportSchema = {
  type: 'object',
  required: [...rawReportMetaSchema.required, 'duplicateOf'],
  properties: {
    ...rawReportMetaSchema.properties,
    duplicateOf: { anyOf: [duplicateOfSchema, { type: 'null' }] },
  },
} as const;

export const runDetailSchema = {
  type: 'object',
  required: [...runSummarySchema.required, 'suites', 'reports'],
  properties: {
    ...runSummarySchema.properties,
    suites: { type: 'array', items: suiteSummarySchema },
    reports: { type: 'array', items: runReportSchema },
  },
} as const;

const statusSchema = { type: 'string', enum: TEST_STATUSES } as const;

const testCaseSchema = {
  type: 'object',
  required: [
    'id', 'suiteId', 'suiteName', 'name', 'classname', 'testKey', 'status', 'durationMs',
    'failureMessage', 'failureType', 'failureDetails',
  ],
  properties: {
    id: { type: 'string' },
    suiteId: { type: 'string' },
    suiteName: { type: 'string' },
    name: { type: 'string' },
    classname: { type: 'string' },
    testKey: { type: 'string' },
    status: statusSchema,
    durationMs: { type: 'integer' },
    failureMessage: nullableString,
    failureType: nullableString,
    failureDetails: nullableString,
  },
} as const;

function pageSchema<T extends object>(items: T) {
  return {
    type: 'object',
    required: ['items', 'total', 'limit', 'offset'],
    properties: {
      items: { type: 'array', items },
      total: { type: 'integer' },
      limit: { type: 'integer' },
      offset: { type: 'integer' },
    },
  } as const;
}

export const runPageSchema = pageSchema(runSummarySchema);
export const testCasePageSchema = pageSchema(testCaseSchema);

export const rawReportListSchema = {
  type: 'object',
  required: ['items'],
  properties: { items: { type: 'array', items: rawReportMetaSchema } },
} as const;

export const testHistorySchema = {
  type: 'object',
  required: ['testKey', 'name', 'classname', 'entries', 'stats'],
  properties: {
    testKey: { type: 'string' },
    name: { type: 'string' },
    classname: { type: 'string' },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        required: ['runId', 'runCreatedAt', 'runLabel', 'testCaseId', 'status', 'durationMs', 'failureMessage'],
        properties: {
          runId: { type: 'string' },
          runCreatedAt: { type: 'string', format: 'date-time' },
          runLabel: nullableString,
          testCaseId: { type: 'string' },
          status: statusSchema,
          durationMs: { type: 'integer' },
          failureMessage: nullableString,
        },
      },
    },
    stats: {
      type: 'object',
      required: ['runsSeen', 'passRate', 'lastFailure', 'flaky'],
      properties: {
        runsSeen: { type: 'integer' },
        passRate: { type: ['number', 'null'], minimum: 0, maximum: 1 },
        lastFailure: {
          type: ['object', 'null'],
          required: ['runId', 'at'],
          properties: { runId: { type: 'string' }, at: { type: 'string', format: 'date-time' } },
        },
        flaky: { type: 'boolean' },
      },
    },
  },
} as const;

/** `limit`/`offset` query parameters with a default and maximum page size. */
export function pagingQuerystring(defaultLimit: number, maxLimit: number) {
  return {
    limit: { type: 'integer', minimum: 1, maximum: maxLimit, default: defaultLimit },
    offset: { type: 'integer', minimum: 0, default: 0 },
  } as const;
}

export const runIdParams = {
  type: 'object',
  required: ['runId'],
  properties: { runId: { type: 'string' } },
} as const;
