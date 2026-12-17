import type { DuplicateOf, RunReport, TestCaseDto } from '@trd/shared';
import { Link, useParams } from 'react-router';
import { getRun, listTests, rawReportUrl } from '../api/client';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ErrorState, Loading } from '../components/LoadState';
import { SegmentedBar } from '../components/SegmentedBar';
import { StatTiles } from '../components/StatTiles';
import { StatusBadge } from '../components/StatusBadge';
import { formatBytes, formatCount, formatDateTime, formatDuration, formatPercent, runTitle } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export const FAILURES_SHOWN = 50;

export function testHistoryPath(testKey: string): string {
  return `/tests/history?${new URLSearchParams({ testKey })}`;
}

export function RunDetailPage() {
  const { runId = '' } = useParams();
  const run = useAsync((signal) => getRun(runId, signal), [runId]);
  const failures = useAsync(
    (signal) => listTests(runId, { statuses: ['error', 'failed'], limit: FAILURES_SHOWN }, signal),
    [runId],
  );

  if (run.error) {
    return (
      <ErrorState
        error={run.error}
        notFound={
          <div className="card empty-state">
            <h1>Run not found</h1>
            <p className="muted">There is no run with the id {runId}.</p>
            <Link to="/">Back to all runs</Link>
          </div>
        }
      />
    );
  }
  if (!run.data) return <Loading />;
  const r = run.data;
  const title = runTitle(r);
  const failing = r.failed + r.errors;

  return (
    <>
      <Breadcrumbs items={[{ label: 'Runs', to: '/' }, { label: title }]} />
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="muted">
            Uploaded {formatDateTime(r.createdAt)} · {r.reportCount} {r.reportCount === 1 ? 'file' : 'files'}
            {r.sourceTimestamp ? <> · tests ran {formatDateTime(r.sourceTimestamp)}</> : null}
          </p>
        </div>
        <Link className="button" to={`/runs/${r.id}/tests`}>
          Explore all tests
        </Link>
      </div>

      <DuplicateNote reports={r.reports} />

      <StatTiles
        label="Run totals"
        tiles={[
          { label: 'Total', value: formatCount(r.tests) },
          { label: 'Passed', value: formatCount(r.passed) },
          { label: 'Failed', value: formatCount(r.failed) },
          { label: 'Errors', value: formatCount(r.errors) },
          { label: 'Skipped', value: formatCount(r.skipped) },
          { label: 'Pass rate', value: formatPercent(r.passRate) },
          { label: 'Duration', value: formatDuration(r.durationMs) },
        ]}
      />
      <SegmentedBar totals={r} />

      <section className="card" aria-labelledby="failures-title">
        <h2 id="failures-title">Failures{failing > 0 ? ` (${formatCount(failing)})` : ''}</h2>
        {failing === 0 ? (
          <p className="success-note">
            <span aria-hidden="true">✓ </span>
            {r.tests === 0
              ? 'This run has no tests.'
              : `All tests passed${r.skipped > 0 ? ` (${formatCount(r.skipped)} skipped)` : ''}.`}
          </p>
        ) : failures.error ? (
          <ErrorState error={failures.error} />
        ) : !failures.data ? (
          <Loading />
        ) : (
          <FailureTable runId={r.id} tests={failures.data.items} total={failures.data.total} />
        )}
      </section>

      <section className="card" aria-labelledby="suites-title">
        <h2 id="suites-title">Suites ({r.suites.length})</h2>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Suite</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Passed</th>
                <th scope="col" className="num">Failed</th>
                <th scope="col" className="num">Errors</th>
                <th scope="col" className="num">Skipped</th>
                <th scope="col" className="num">Duration</th>
              </tr>
            </thead>
            <tbody>
              {r.suites.map((s) => (
                <tr key={s.id}>
                  <th scope="row">
                    <Link to={`/runs/${r.id}/tests?suite=${encodeURIComponent(s.id)}`}>{s.name}</Link>
                  </th>
                  <td className="num">{formatCount(s.tests)}</td>
                  <td className="num">{formatCount(s.passed)}</td>
                  <td className="num">{formatCount(s.failed)}</td>
                  <td className="num">{formatCount(s.errors)}</td>
                  <td className="num">{formatCount(s.skipped)}</td>
                  <td className="num">{formatDuration(s.durationMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="reports-title">
        <h2 id="reports-title">Raw reports</h2>
        <ul className="report-list">
          {r.reports.map((report) => (
            <li key={report.id}>
              <a href={rawReportUrl(r.id, report.id)} download={report.filename}>
                {report.filename}
              </a>{' '}
              <span className="muted">{formatBytes(report.sizeBytes)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

type DuplicateReport = RunReport & { duplicateOf: DuplicateOf };

/** Says which files of this run an earlier run already holds, with a link to it. */
function DuplicateNote({ reports }: { reports: RunReport[] }) {
  const duplicates = reports.filter((r): r is DuplicateReport => r.duplicateOf !== null);
  if (duplicates.length === 0) return null;

  const summary =
    duplicates.length === reports.length
      ? reports.length === 1
        ? 'This file was uploaded before.'
        : `All ${reports.length} files were uploaded before.`
      : `${duplicates.length} of ${reports.length} files were uploaded before.`;

  return (
    <div className="note" role="note" aria-label="Duplicate files">
      <p>
        <strong>{summary}</strong>
      </p>
      <ul>
        {duplicates.map(({ id, filename, duplicateOf: original }) => {
          const runLink = (
            <Link to={`/runs/${original.runId}`}>
              {runTitle({ label: original.runLabel, createdAt: original.runCreatedAt })}
            </Link>
          );
          return (
            <li key={id}>
              {original.filename === filename ? (
                <>
                  {filename} was already uploaded in {runLink}.
                </>
              ) : (
                <>
                  {filename} is identical to {original.filename} in {runLink}.
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FailureTable({ runId, tests, total }: { runId: string; tests: TestCaseDto[]; total: number }) {
  return (
    <>
      <div className="table-scroll">
        <table className="table" aria-label="Failing tests">
          <thead>
            <tr>
              <th scope="col">Status</th>
              <th scope="col">Test</th>
              <th scope="col">Suite</th>
              <th scope="col">Message</th>
            </tr>
          </thead>
          <tbody>
            {tests.map((t) => (
              <tr key={t.id}>
                <td>
                  <StatusBadge status={t.status} />
                </td>
                <th scope="row">
                  <Link to={testHistoryPath(t.testKey)}>{t.name}</Link>
                </th>
                <td>{t.suiteName}</td>
                <td className="message-cell">{t.failureMessage ?? <span className="muted">No message</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        <Link to={`/runs/${runId}/tests?status=error,failed`}>
          {total > tests.length ? `Show all ${formatCount(total)} failing tests` : 'Inspect failures in the test explorer'}
        </Link>
      </p>
    </>
  );
}
