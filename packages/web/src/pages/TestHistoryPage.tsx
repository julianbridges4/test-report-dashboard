import { Link, useSearchParams } from 'react-router';
import { getTestHistory } from '../api/client';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { DurationChart } from '../components/DurationChart';
import { ErrorState, Loading } from '../components/LoadState';
import { StatTiles } from '../components/StatTiles';
import { StatusBadge } from '../components/StatusBadge';
import { StatusStrip } from '../components/StatusStrip';
import { formatDateTime, formatDuration, formatPercent, runTitle } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export const HISTORY_LIMIT = 50;

export function TestHistoryPage() {
  const [params] = useSearchParams();
  const testKey = params.get('testKey') ?? '';
  const history = useAsync(
    (signal) => (testKey ? getTestHistory(testKey, HISTORY_LIMIT, signal) : Promise.resolve(undefined)),
    [testKey],
  );

  if (!testKey) return <p className="alert">No test selected. Open a test from a run to see its history.</p>;
  if (history.error) {
    return (
      <ErrorState
        error={history.error}
        notFound={
          <div className="card empty-state">
            <h1>Test not found</h1>
            <p className="muted">No run contains a test with the key {testKey}.</p>
            <Link to="/">Back to all runs</Link>
          </div>
        }
      />
    );
  }
  if (!history.data) return <Loading />;
  const h = history.data;

  const entries = h.entries.map((e) => ({ ...e, runName: runTitle({ label: e.runLabel, createdAt: e.runCreatedAt }) }));
  const oldestFirst = [...entries].reverse();
  const lastFailure = h.stats.lastFailure;
  const lastFailureEntry = lastFailure ? entries.find((e) => e.runId === lastFailure.runId) : undefined;

  return (
    <>
      <Breadcrumbs items={[{ label: 'Runs', to: '/' }, { label: h.name }]} />
      <div className="page-header">
        <div>
          <h1>
            {h.name}{' '}
            {h.stats.flaky ? (
              <span className="flaky-badge">
                <span aria-hidden="true">⚠ </span>Flaky
              </span>
            ) : null}
          </h1>
          <p className="muted">{h.classname}</p>
        </div>
      </div>

      <StatTiles
        label="Test history summary"
        tiles={[
          { label: 'Pass rate', value: formatPercent(h.stats.passRate) },
          { label: 'Runs seen', value: h.stats.runsSeen },
          {
            label: 'Last failure',
            value: lastFailure ? (
              <Link to={`/runs/${lastFailure.runId}`}>
                {lastFailureEntry?.runName ?? `Run of ${formatDateTime(lastFailure.at)}`}
              </Link>
            ) : (
              'Never'
            ),
          },
          {
            label: 'Stability',
            value: h.stats.flaky ? 'Flaky' : 'Stable',
            detail: h.stats.flaky ? 'flips between pass and fail' : undefined,
          },
        ]}
      />

      <StatusStrip cells={oldestFirst.map((e) => ({ runId: e.runId, runName: e.runName, status: e.status }))} />
      <DurationChart points={oldestFirst.map((e) => ({ runId: e.runId, name: e.runName, at: e.runCreatedAt, durationMs: e.durationMs }))} />

      <section className="card" aria-labelledby="entries-title">
        <h2 id="entries-title">
          Results by run{h.stats.runsSeen > entries.length ? ` (latest ${entries.length} of ${h.stats.runsSeen})` : ''}
        </h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Run</th>
                <th scope="col">Uploaded</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">Duration</th>
                <th scope="col">Message</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.testCaseId}>
                  <th scope="row">
                    <Link to={`/runs/${e.runId}`}>{e.runName}</Link>
                  </th>
                  <td>{formatDateTime(e.runCreatedAt)}</td>
                  <td>
                    <StatusBadge status={e.status} />
                  </td>
                  <td className="num">{formatDuration(e.durationMs)}</td>
                  <td className="message-cell">{e.failureMessage ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
