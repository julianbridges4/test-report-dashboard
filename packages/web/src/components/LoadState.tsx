import type { ReactNode } from 'react';
import { ApiRequestError } from '../api/client';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="muted" role="status">
      {label}
    </p>
  );
}

/** Error message for a failed request; 404s get `notFound` instead. */
export function ErrorState({ error, notFound }: { error: unknown; notFound?: ReactNode }) {
  if (notFound && error instanceof ApiRequestError && error.status === 404) return <>{notFound}</>;
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <div className="alert" role="alert">
      <strong>Could not load the data.</strong> {message}
    </div>
  );
}
