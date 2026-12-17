import type { FastifyInstance } from 'fastify';
import type { HealthResponse } from '@trd/shared';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            properties: { status: { type: 'string', enum: ['ok'] } },
            required: ['status'],
          },
        },
      },
    },
    async (): Promise<HealthResponse> => ({ status: 'ok' }),
  );
}
