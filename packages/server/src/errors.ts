/**
 * An error with an HTTP status and an API error code. The error handler turns
 * it into `{ error: { code, message } }`.
 */
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
