import { Link, useNavigate, useSearchParams } from 'react-router';
import { listRuns } from '../api/client';
import { ErrorState, Loading } from '../components/LoadState';
import { Pagination } from '../components/Pagination';
import { TrendChart } from '../components/TrendChart';
import { formatCount, formatDateTime, formatDuration, formatPercent, runTitle } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export const RUNS_PAGE_SIZE = 20;
export const TREND_RUNS = 30;

export function RunsPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const offset = (page - 1) * RUNS_PAGE_SIZE;

  const runs = useAsync((signal) => listRuns({ limit: RUNS_PAGE_SIZE, offset }, signal), [offset]);
  const trend = useAsync((signal) => listRuns({ limit: TREND_RUNS }, signal), []);

  const header = (
    <div className="page-header">
      <h1>Runs</h1>
      <Link className="button button-primary" to="/upload">
        Upload results
      </Link>
    </div>
  );

  if (runs.error) return <>{header}<ErrorState error={runs.error} /></>;
  if (!runs.data) return <>{header}<Loading /></>;

  if (runs.data.total === 0) {
    return (
      <>
        {header}
        <div className="card empty-state">
          <h2>No runs yet</h2>
          <p className="muted">Upload a JUnit XML report to see its results here.</p>
          <Link className="button button-primary" to="/upload">
            Upload results
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      {trend.data ? <TrendChart runs={trend.data.items} /> : null}

      <section className={`card${runs.loading ? ' is-refreshing' : ''}`} aria-labelledby="history-title">
        <h2 id="history-title">Run history</h2>
        <div className="table-scroll">
          <table className="table table-clickable">
            <thead>
              <tr>
                <th scope="col">Run</th>
                <th scope="col">Uploaded</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Passed</th>
                <th scope="col" className="num">Failed</th>
                <th scope="col" className="num">Errors</th>
                <th scope="col" className="num">Skipped</th>
                <th scope="col" className="num">Pass rate</th>
                <th scope="col" className="num">Duration</th>
              </tr>
            </thead>
            <tbody>
              {runs.data.items.map((run) => (
                <tr key={run.id} onClick={() => navigate(`/runs/${run.id}`)}>
                  <th scope="row">
                    <Link to={`/runs/${run.id}`} onClick={(e) => e.stopPropagation()}>
                      {runTitle(run)}
                    </Link>
                  </th>
                  <td>{formatDateTime(run.createdAt)}</td>
                  <td className="num">{formatCount(run.tests)}</td>
                  <td className="num">{formatCount(run.passed)}</td>
                  <td className="num">{formatCount(run.failed)}</td>
                  <td className="num">{formatCount(run.errors)}</td>
                  <td className="num">{formatCount(run.skipped)}</td>
                  <td className="num">
                    <span className={`rate ${run.failed + run.errors > 0 ? 'rate-bad' : 'rate-good'}`}>
                      {formatPercent(run.passRate)}
                    </span>
                  </td>
                  <td className="num">{formatDuration(run.durationMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          offset={offset}
          limit={RUNS_PAGE_SIZE}
          total={runs.data.total}
          noun="runs"
          onPage={(next) => setParams(next === 0 ? {} : { page: String(next / RUNS_PAGE_SIZE + 1) })}
        />
      </section>
    </>
  );
}
