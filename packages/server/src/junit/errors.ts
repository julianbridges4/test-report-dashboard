export type JUnitParseErrorCode = 'MALFORMED_XML' | 'NOT_JUNIT';

/**
 * Thrown by parseJUnit(). `message` describes the problem without the file
 * name (e.g. "not well-formed XML: ..."); the caller adds the file name.
 */
export class JUnitParseError extends Error {
  override readonly name = 'JUnitParseError';

  constructor(
    readonly code: JUnitParseErrorCode,
    message: string,
  ) {
    super(message);
  }
}
