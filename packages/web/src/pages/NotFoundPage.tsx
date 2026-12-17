import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="card empty-state">
      <h1>Page not found</h1>
      <Link to="/">Go to all runs</Link>
    </div>
  );
}
