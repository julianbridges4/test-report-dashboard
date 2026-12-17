import type { RunSummary, Totals } from '@trd/shared';
import { useNavigate } from 'react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from 'recharts';
import { STATUS_META, formatCount, formatDateTime, formatPercent, runTitle } from '../lib/format';

/**
 * Failing tests per run, stacked (failed at the baseline, errors on top).
 * Passed counts would dwarf failures, so they live in the tooltip and table.
 */
const STACK = [
  { key: 'failed', status: 'failed' },
  { key: 'errors', status: 'error' },
] as const satisfies ReadonlyArray<{ key: keyof Totals; status: keyof typeof STATUS_META }>;

type Datum = Totals & { id: string; name: string; createdAt: string; passRate: number };

const GAP = 2;
const RADIUS = 4;

/** Runs (any order) → chart data, oldest first. */
export function toTrendData(runs: RunSummary[]): Datum[] {
  return [...runs]
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    .map((r) => ({
      id: r.id,
      name: runTitle(r),
      createdAt: r.createdAt,
      passRate: r.passRate,
      tests: r.tests,
      passed: r.passed,
      failed: r.failed,
      errors: r.errors,
      skipped: r.skipped,
    }));
}

/**
 * Stacked segment: square at the baseline, 4px rounded data-end on the topmost
 * non-zero segment, and a 2px surface gap between segments.
 */
function segmentShape(key: (typeof STACK)[number]['key']) {
  return function Segment(props: BarShapeProps) {
    const datum = props.payload as Datum;
    const present = STACK.filter((s) => datum[s.key] > 0).map((s) => s.key);
    const isTop = present[present.length - 1] === key;
    const isBottom = present[0] === key;
    const { x, width } = props;
    const y = props.y;
    const height = props.height - (isBottom ? 0 : GAP);
    if (height <= 0 || width <= 0) return <g />;

    const r = isTop ? Math.min(RADIUS, height, width / 2) : 0;
    const d = [
      `M${x},${y + height}`,
      `V${y + r}`,
      r ? `Q${x},${y} ${x + r},${y}` : '',
      `H${x + width - r}`,
      r ? `Q${x + width},${y} ${x + width},${y + r}` : '',
      `V${y + height}`,
      'Z',
    ].join(' ');
    const status = STACK.find((s) => s.key === key)!.status;
    return <path d={d} className={`fill-${status}${props.isActive ? ' is-active' : ''}`} />;
  };
}

function TrendTooltip({ active, payload }: TooltipContentProps) {
  const datum = payload?.[0]?.payload as Datum | undefined;
  if (!active || !datum) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{datum.name}</div>
      <div className="muted">{formatDateTime(datum.createdAt)}</div>
      <ul>
        {[...STACK].reverse().map((s) => (
          <li key={s.key}>
            <span className={`line-key fill-${s.status}`} aria-hidden="true" />
            <strong>{formatCount(datum[s.key])}</strong> {STATUS_META[s.status].label.toLowerCase()}
          </li>
        ))}
      </ul>
      <div className="muted">
        {formatCount(datum.tests)} tests · {formatPercent(datum.passRate)} pass rate
      </div>
    </div>
  );
}

const truncate = (s: string, n = 14) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Test results of recent runs as stacked columns, with a legend and a table view. */
export function TrendChart({ runs }: { runs: RunSummary[] }) {
  const navigate = useNavigate();
  const data = toTrendData(runs);
  if (data.length === 0) return null;
  const anyFailing = data.some((d) => d.failed + d.errors > 0);
  const span = data.length === 1 ? 'the last run' : `the last ${data.length} runs`;

  return (
    <figure className="card chart-card" aria-labelledby="trend-title">
      <div className="chart-header">
        <h2 id="trend-title">Failing tests in {span}</h2>
        <div className="legend" aria-hidden="true">
          {[...STACK].reverse().map((s) => (
            <span key={s.key} className="legend-item">
              <span className={`legend-swatch fill-${s.status}`} />
              {STATUS_META[s.status].label}
            </span>
          ))}
        </div>
      </div>
      {anyFailing ? null : (
        <p className="success-note">
          <span aria-hidden="true">✓ </span>No failing tests in {span}.
        </p>
      )}
      <div className="chart-body" aria-hidden="true" hidden={!anyFailing}>
        <ResponsiveContainer width="100%" height={240} initialDimension={{ width: 800, height: 240 }}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} />
            <XAxis dataKey="name" tickFormatter={(v: string) => truncate(v)} tickLine={false} minTickGap={12} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => formatCount(v)} />
            <Tooltip content={(props) => <TrendTooltip {...props} />} isAnimationActive={false} />
            {STACK.map((s) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="tests"
                maxBarSize={24}
                isAnimationActive={false}
                shape={segmentShape(s.key)}
                onClick={(entry: { payload?: Datum }) => entry.payload && navigate(`/runs/${entry.payload.id}`)}
                style={{ cursor: 'pointer' }}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="table-view">
        <summary>Show the chart as a table</summary>
        <table className="table">
          <caption className="sr-only">Results of the last runs, oldest first</caption>
          <thead>
            <tr>
              <th scope="col">Run</th>
              <th scope="col" className="num">Total</th>
              <th scope="col" className="num">Passed</th>
              <th scope="col" className="num">Failed</th>
              <th scope="col" className="num">Errors</th>
              <th scope="col" className="num">Skipped</th>
              <th scope="col" className="num">Pass rate</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.id}>
                <th scope="row">{d.name}</th>
                <td className="num">{formatCount(d.tests)}</td>
                <td className="num">{formatCount(d.passed)}</td>
                <td className="num">{formatCount(d.failed)}</td>
                <td className="num">{formatCount(d.errors)}</td>
                <td className="num">{formatCount(d.skipped)}</td>
                <td className="num">{formatPercent(d.passRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
