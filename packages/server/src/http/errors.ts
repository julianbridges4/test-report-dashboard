import type { FastifyError, FastifyInstance } from 'fastify';
import type { ApiError } from '@trd/shared';
import { AppError } from '../errors.js';

/** Maps framework and plugin errors to `{ error: { code, message } }` responses. */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler<FastifyError | AppError>((err, request, reply) => {
    const { status, code, message } = toApiError(err);
    if (status >= 500) request.log.error(err);
    const body: ApiError = { error: { code, message } };
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((request, reply) => {
    const body: ApiError = {
      error: { code: 'NOT_FOUND', message: `Route ${request.method} ${request.url} not found` },
    };
    return reply.status(404).send(body);
  });
}

function toApiError(err: FastifyError | AppError): { status: number; code: string; message: string } {
  if (err instanceof AppError) return { status: err.statusCode, code: err.code, message: err.message };

  if (err.validation) return { status: 400, code: 'VALIDATION_ERROR', message: err.message };

  switch (err.code) {
    case 'FST_INVALID_MULTIPART_CONTENT_TYPE':
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return {
        status: 415,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Expected a multipart/form-data request',
      };
    case 'FST_FILES_LIMIT':
      return { status: 400, code: 'TOO_MANY_FILES', message: 'Too many files in one upload' };
    case 'FST_PARTS_LIMIT':
    case 'FST_FIELDS_LIMIT':
      return { status: 400, code: 'VALIDATION_ERROR', message: 'Too many form fields' };
  }

  const status = err.statusCode ?? 500;
  if (status >= 400 && status < 500) return { status, code: 'BAD_REQUEST', message: err.message };
  return { status: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}
