import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { formatDateTime, formatDuration } from '../lib/format';

export type DurationPoint = { runId: string; name: string; at: string; durationMs: number };

function DurationTooltip({ active, payload }: TooltipContentProps) {
  const point = payload?.[0]?.payload as DurationPoint | undefined;
  if (!active || !point) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{point.name}</div>
      <div className="muted">{formatDateTime(point.at)}</div>
      <div>
        <span className="line-key series-1" aria-hidden="true" />
        <strong>{formatDuration(point.durationMs)}</strong> duration
      </div>
    </div>
  );
}

/** One series (duration per run, oldest first): no legend, the title names it. */
export function DurationChart({ points }: { points: DurationPoint[] }) {
  if (points.length < 2) return null;
  return (
    <figure className="card chart-card" aria-labelledby="duration-title">
      <div className="chart-header">
        <h2 id="duration-title">Duration per run</h2>
      </div>
      <div className="chart-body" aria-hidden="true">
        <ResponsiveContainer width="100%" height={200} initialDimension={{ width: 800, height: 200 }}>
          <LineChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="name" tickLine={false} minTickGap={12} tickFormatter={(v: string) => (v.length > 14 ? `${v.slice(0, 13)}…` : v)} />
            <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => formatDuration(v)} />
            <Tooltip content={(props) => <DurationTooltip {...props} />} isAnimationActive={false} />
            <Line
              type="linear"
              dataKey="durationMs"
              className="series-1-line"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={{ r: 4, strokeWidth: 2, className: 'series-1-dot' }}
              activeDot={{ r: 5, strokeWidth: 2, className: 'series-1-dot' }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="muted chart-note">The table below lists every duration.</p>
    </figure>
  );
}
