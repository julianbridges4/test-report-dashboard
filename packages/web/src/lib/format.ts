import type { RunSummary, TestStatus } from '@trd/shared';

/** 250 ms · 1.5 s · 2 min 5 s · 1 h 3 min */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1).replace(/\.0$/, '') : Math.round(seconds)} s`;
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return secs > 0 ? `${minutes} min ${secs} s` : `${minutes} min`;
}

/** 0.6667 → "67%"; never rounds a non-perfect rate up to 100% or a non-zero one down to 0%. */
export function formatPercent(rate: number | null): string {
  if (rate === null) return '—';
  let pct = Math.round(rate * 100);
  if (pct === 100 && rate < 1) pct = 99;
  if (pct === 0 && rate > 0) pct = 1;
  return `${pct}%`;
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat().format(n);
}

/** The run's label, or its upload time when it has none. */
export function runTitle(run: Pick<RunSummary, 'label' | 'createdAt'>): string {
  return run.label ?? `Run of ${formatDateTime(run.createdAt)}`;
}

export const STATUS_ORDER: TestStatus[] = ['error', 'failed', 'skipped', 'passed'];

export const STATUS_META: Record<TestStatus, { label: string; icon: string }> = {
  passed: { label: 'Passed', icon: '✓' },
  failed: { label: 'Failed', icon: '✕' },
  error: { label: 'Error', icon: '!' },
  skipped: { label: 'Skipped', icon: '–' },
};

/** Failing = failed + errors. */
export function failingCount(run: Pick<RunSummary, 'failed' | 'errors'>): number {
  return run.failed + run.errors;
}
