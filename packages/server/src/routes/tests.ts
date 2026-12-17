import type { FastifyInstance } from 'fastify';
import type { TestHistory } from '@trd/shared';
import type { Db } from '../db/client.js';
import { errorSchema, testHistorySchema } from '../http/schemas.js';
import { getTestHistory } from '../tests/history.js';

export async function testsRoutes(app: FastifyInstance, { db }: { db: Db }): Promise<void> {
  app.get<{ Querystring: { testKey: string; limit: number } }>(
    '/api/tests/history',
    {
      schema: {
        summary: "One test's results across all runs, with pass rate and flakiness",
        querystring: {
          type: 'object',
          required: ['testKey'],
          properties: {
            testKey: { type: 'string', minLength: 1, description: '`classname::name`' },
            limit: { type: 'integer', minimum: 1, maximum: 500, default: 50 },
          },
        },
        response: { 200: testHistorySchema, '4xx': errorSchema },
      },
    },
    async (request): Promise<TestHistory> => getTestHistory(db, request.query.testKey, request.query.limit),
  );
}
