import type { Totals, TestStatus } from '@trd/shared';
import { STATUS_META, formatCount, formatPercent } from '../lib/format';

const ORDER: Array<{ status: TestStatus; key: keyof Totals }> = [
  { status: 'passed', key: 'passed' },
  { status: 'failed', key: 'failed' },
  { status: 'error', key: 'errors' },
  { status: 'skipped', key: 'skipped' },
];

/** Below this share a block is too narrow to print its count. */
const MIN_LABEL_SHARE = 0.06;

/**
 * Tall segmented bar: one run split by status. Counts (not percentages, which
 * would clash with the pass rate that leaves skipped tests out) are printed in
 * the blocks that fit them; the stat tiles above carry every count.
 */
export function SegmentedBar({ totals }: { totals: Totals }) {
  if (totals.tests === 0) return null;
  const parts = ORDER.map((p) => ({ ...p, count: totals[p.key], share: totals[p.key] / totals.tests })).filter(
    (p) => p.count > 0,
  );
  const description = parts
    .map((p) => `${STATUS_META[p.status].label}: ${p.count} (${formatPercent(p.share)})`)
    .join(', ');

  return (
    <figure className="segmented">
      <div className="segmented-bar" role="img" aria-label={`Results by status. ${description}`}>
        {parts.map((p) => (
          <div
            key={p.status}
            className={`segment fill-${p.status}`}
            style={{ flexGrow: p.count }}
            title={`${STATUS_META[p.status].label}: ${p.count} of ${totals.tests} (${formatPercent(p.share)})`}
          >
            {p.share >= MIN_LABEL_SHARE ? <span aria-hidden="true">{formatCount(p.count)}</span> : null}
          </div>
        ))}
      </div>
      <figcaption className="legend" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.status} className="legend-item">
            <span className={`legend-swatch fill-${p.status}`} />
            {STATUS_META[p.status].label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
