import type { TestStatus } from '@trd/shared';
import { STATUS_META } from '../lib/format';

/** Status as icon + text label; color is never the only cue. */
export function StatusBadge({ status }: { status: TestStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className={`status-badge status-${status}`}>
      <span className="status-icon" aria-hidden="true">
        {meta.icon}
      </span>
      {meta.label}
    </span>
  );
}
