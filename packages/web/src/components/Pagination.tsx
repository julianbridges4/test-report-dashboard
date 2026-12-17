import { formatCount } from '../lib/format';

type Props = {
  offset: number;
  limit: number;
  total: number;
  noun: string;
  onPage: (offset: number) => void;
};

/** "1–20 of 25 runs" with previous/next buttons. */
export function Pagination({ offset, limit, total, noun, onPage }: Props) {
  if (total === 0) return null;
  const first = offset + 1;
  const last = Math.min(offset + limit, total);
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted">
        {formatCount(first)}–{formatCount(last)} of {formatCount(total)} {noun}
      </span>
      <div className="pagination-buttons">
        <button type="button" className="button" disabled={offset === 0} onClick={() => onPage(Math.max(0, offset - limit))}>
          Previous
        </button>
        <button type="button" className="button" disabled={last >= total} onClick={() => onPage(offset + limit)}>
          Next
        </button>
      </div>
    </nav>
  );
}
