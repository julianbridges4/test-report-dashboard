import { createHash } from 'node:crypto';
import type { Totals } from '@trd/shared';
import { AppError } from '../errors.js';
import { JUnitParseError, parseJUnit, type ParsedReport } from '../junit/index.js';

export type UploadedFile = { filename: string; contentType: string; bytes: Buffer };

export type PreparedReport = {
  filename: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  /** The uploaded bytes decoded as UTF-8 (BOM kept), so re-encoding gives the same bytes. */
  xml: string;
  parsed: ParsedReport;
};

export type PreparedRun = Totals & {
  label: string | null;
  durationMs: number;
  sourceTimestamp: Date | null;
  reports: PreparedReport[];
};

export const MAX_LABEL_LENGTH = 200;

/**
 * Validates and parses every uploaded file and combines them into one run.
 * Pure: no I/O. Throws AppError on the first invalid file, so nothing is stored.
 */
export function prepareRun(files: UploadedFile[], label: string | null): PreparedRun {
  if (files.length === 0) {
    throw new AppError(400, 'NO_FILES', 'No files uploaded: send one or more JUnit XML files in the "files" field');
  }
  const reports = files.map(prepareReport);

  const timestamps = reports.flatMap((r) =>
    r.parsed.sourceTimestamp ? [r.parsed.sourceTimestamp.getTime()] : [],
  );
  const sum = (pick: (r: ParsedReport) => number) => reports.reduce((n, r) => n + pick(r.parsed), 0);

  return {
    label: normalizeLabel(label),
    tests: sum((r) => r.tests),
    passed: sum((r) => r.passed),
    failed: sum((r) => r.failed),
    errors: sum((r) => r.errors),
    skipped: sum((r) => r.skipped),
    durationMs: sum((r) => r.durationMs),
    sourceTimestamp: timestamps.length > 0 ? new Date(Math.min(...timestamps)) : null,
    reports,
  };
}

/** Trims the label; blank means no label. Throws when it is too long. */
export function normalizeLabel(label: string | null): string | null {
  const trimmed = label?.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_LABEL_LENGTH) {
    throw new AppError(400, 'VALIDATION_ERROR', `label must be at most ${MAX_LABEL_LENGTH} characters`);
  }
  return trimmed;
}

/** Keeps only the last path segment of a client-supplied file name. */
export function safeFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop()?.trim();
  return base ? base : '(unnamed file)';
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function prepareReport(file: UploadedFile): PreparedReport {
  const filename = safeFilename(file.filename);

  let xml: string;
  try {
    xml = utf8.decode(file.bytes);
  } catch {
    throw new AppError(400, 'MALFORMED_XML', `${filename} is not well-formed XML: it is not valid UTF-8`);
  }

  let parsed: ParsedReport;
  try {
    parsed = parseJUnit(xml);
  } catch (err) {
    if (!(err instanceof JUnitParseError)) throw err;
    const status = err.code === 'NOT_JUNIT' ? 422 : 400;
    throw new AppError(status, err.code, `${filename} is ${err.message}`);
  }

  return {
    filename,
    contentType: file.contentType || 'application/octet-stream',
    sizeBytes: file.bytes.length,
    sha256: createHash('sha256').update(file.bytes).digest('hex'),
    xml,
    parsed,
  };
}
