import type { TestStatus } from '@trd/shared';
import { Link } from 'react-router';
import { STATUS_META } from '../lib/format';

export type StripCell = { runId: string; runName: string; status: TestStatus };

/** One cell per run, oldest → newest. Each cell shows an icon and links to its run. */
export function StatusStrip({ cells }: { cells: StripCell[] }) {
  return (
    <figure className="card strip-card">
      <figcaption id="strip-title" className="chart-header">
        <h2>Status per run</h2>
        <span className="muted">oldest → newest</span>
      </figcaption>
      <ol className="status-strip" aria-labelledby="strip-title">
        {cells.map((cell) => {
          const meta = STATUS_META[cell.status];
          return (
            <li key={`${cell.runId}-${cell.status}`}>
              <Link
                to={`/runs/${cell.runId}`}
                className={`strip-cell fill-${cell.status}`}
                aria-label={`${cell.runName}: ${meta.label}`}
                title={`${cell.runName}: ${meta.label}`}
              >
                <span aria-hidden="true">{meta.icon}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
