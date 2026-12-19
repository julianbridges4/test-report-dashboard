import swagger, { type FastifyDynamicSwaggerOptions } from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import { DEFAULT_MAX_FILES } from './limits.js';
import { MAX_LABEL_LENGTH } from '../runs/prepare.js';

export const OPENAPI_PATH = '/api/openapi.json';
export const DOCS_PATH = '/api/docs';

/**
 * Registers @fastify/swagger (must run before the routes), serves the
 * generated OpenAPI 3.1 document at /api/openapi.json, and serves an
 * interactive Swagger UI for it at /api/docs. The UI's own routes are hidden
 * from the document.
 */
export async function registerOpenApi(app: FastifyInstance): Promise<void> {
  const transform: FastifyDynamicSwaggerOptions['transform'] = ({ schema, url, route }) => {
    // The upload body is read from the multipart stream, not validated by
    // Fastify, so it is described here for the docs only.
    if (url === '/api/runs' && route.method === 'POST') {
      return {
        url,
        schema: {
          ...schema,
          body: {
            type: 'object',
            required: ['files'],
            properties: {
              files: {
                type: 'array',
                maxItems: DEFAULT_MAX_FILES,
                items: { type: 'string', format: 'binary' },
                description: 'One or more JUnit XML files (max 10 MB each); together they form one run',
              },
              label: { type: 'string', maxLength: MAX_LABEL_LENGTH, description: 'Optional run label' },
            },
          },
        },
      };
    }
    return { url, schema };
  };

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Test Report Dashboard API',
        version: '1.0.0',
        description:
          'Upload JUnit XML results and read the stored history. Errors use ' +
          '`{ "error": { "code": string, "message": string } }`.',
      },
    },
    transform,
  });

  app.get(OPENAPI_PATH, { schema: { hide: true } }, async () => app.swagger());

  await app.register(swaggerUi, { routePrefix: DOCS_PATH });
}
