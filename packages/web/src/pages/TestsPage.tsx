import { TEST_STATUSES, type TestCaseDto, type TestStatus } from '@trd/shared';
import { Fragment, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { getRun, listTests } from '../api/client';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ErrorState, Loading } from '../components/LoadState';
import { Pagination } from '../components/Pagination';
import { StatusBadge } from '../components/StatusBadge';
import { STATUS_META, STATUS_ORDER, formatCount, formatDuration, runTitle } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { testHistoryPath } from './RunDetailPage';

export const TESTS_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;

const COUNT_KEY = { passed: 'passed', failed: 'failed', error: 'errors', skipped: 'skipped' } as const;

/** Reads `status=failed,error` from the URL, ignoring unknown values. */
export function parseStatuses(value: string | null): TestStatus[] {
  if (!value) return [];
  const wanted = new Set(value.split(','));
  return STATUS_ORDER.filter((s) => wanted.has(s) && (TEST_STATUSES as readonly string[]).includes(s));
}

export function TestsPage() {
  const { runId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const statuses = parseStatuses(params.get('status'));
  const suiteId = params.get('suite') ?? '';
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const offset = (page - 1) * TESTS_PAGE_SIZE;

  const [search, setSearch] = useState(q);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  /** Changes some query parameters; any filter change goes back to page 1. */
  function update(changes: Record<string, string | null>, options: { replace?: boolean } = {}) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: options.replace },
    );
  }

  // Debounced search box → URL
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => update({ q: search.trim() || null }, { replace: true }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text should restart the timer
  }, [search]);

  const run = useAsync((signal) => getRun(runId, signal), [runId]);
  const statusKey = statuses.join(',');
  const tests = useAsync(
    (signal) =>
      listTests(runId, { statuses, suiteId: suiteId || undefined, q: q || undefined, limit: TESTS_PAGE_SIZE, offset }, signal),
    [runId, statusKey, suiteId, q, offset],
  );

  if (run.error) return <ErrorState error={run.error} notFound={<p className="alert">Run {runId} not found.</p>} />;
  if (!run.data) return <Loading />;
  const r = run.data;
  const title = runTitle(r);

  function toggleStatus(status: TestStatus) {
    const next = statuses.includes(status) ? statuses.filter((s) => s !== status) : [...statuses, status];
    update({ status: STATUS_ORDER.filter((s) => next.includes(s)).join(',') || null });
  }

  function toggleRow(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Runs', to: '/' }, { label: title, to: `/runs/${r.id}` }, { label: 'Tests' }]} />
      <div className="page-header">
        <h1>Tests in {title}</h1>
      </div>

      <div className="filters" role="search">
        <div className="chip-group" role="group" aria-label="Filter by status">
          {STATUS_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              className={`chip chip-${status}`}
              aria-pressed={statuses.includes(status)}
              onClick={() => toggleStatus(status)}
            >
              <span className="status-icon" aria-hidden="true">
                {STATUS_META[status].icon}
              </span>
              {STATUS_META[status].label}
              <span className="chip-count">{formatCount(r[COUNT_KEY[status]])}</span>
            </button>
          ))}
        </div>
        <label className="field-inline">
          <span>Suite</span>
          <select value={suiteId} onChange={(e) => update({ suite: e.target.value || null })}>
            <option value="">All suites</option>
            {r.suites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline field-search">
          <span>Search tests</span>
          <input type="search" value={search} placeholder="Name or class" onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      <section className={`card${tests.loading ? ' is-refreshing' : ''}`} aria-label="Test results">
        {tests.error ? (
          <ErrorState error={tests.error} />
        ) : !tests.data ? (
          <Loading />
        ) : tests.data.total === 0 ? (
          <p className="muted empty-inline">No tests match these filters.</p>
        ) : (
          <>
            <div className="table-scroll">
              <table className="table tests-table">
                <thead>
                  <tr>
                    <th scope="col">Status</th>
                    <th scope="col">Test</th>
                    <th scope="col">Suite</th>
                    <th scope="col" className="num">Duration</th>
                    <th scope="col">
                      <span className="sr-only">History</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tests.data.items.map((t) => (
                    <TestRow key={t.id} test={t} open={expanded.has(t.id)} onToggle={() => toggleRow(t.id)} />
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              offset={offset}
              limit={TESTS_PAGE_SIZE}
              total={tests.data.total}
              noun="tests"
              onPage={(next) => update({ page: next === 0 ? null : String(next / TESTS_PAGE_SIZE + 1) })}
            />
          </>
        )}
      </section>
    </>
  );
}

function TestRow({ test, open, onToggle }: { test: TestCaseDto; open: boolean; onToggle: () => void }) {
  const hasDetails = Boolean(test.failureMessage || test.failureType || test.failureDetails);
  const detailsId = `details-${test.id}`;
  return (
    <Fragment>
      <tr className={open ? 'is-open' : undefined}>
        <td>
          <StatusBadge status={test.status} />
        </td>
        <th scope="row">
          {hasDetails ? (
            <button type="button" className="disclosure" aria-expanded={open} aria-controls={detailsId} onClick={onToggle}>
              <span className="disclosure-icon" aria-hidden="true">
                ▸
              </span>
              {test.name}
            </button>
          ) : (
            <span className="test-name">{test.name}</span>
          )}
          {test.classname !== test.suiteName ? <div className="muted small">{test.classname}</div> : null}
        </th>
        <td>{test.suiteName}</td>
        <td className="num">{formatDuration(test.durationMs)}</td>
        <td className="num">
          <Link to={testHistoryPath(test.testKey)} aria-label={`History of ${test.name}`}>
            History
          </Link>
        </td>
      </tr>
      {hasDetails && open ? (
        <tr id={detailsId} className="details-row">
          <td colSpan={5}>
            {test.failureMessage ? <p className="failure-message">{test.failureMessage}</p> : null}
            {test.failureType ? <p className="muted small">{test.failureType}</p> : null}
            {test.failureDetails ? (
              <pre className="stack" aria-label="Stack trace">
                {test.failureDetails}
              </pre>
            ) : null}
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}
