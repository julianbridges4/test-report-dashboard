import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Loading } from './LoadState';

/** Shown while a page's code loads; distinct from a page's own "Loading…" for data. */
export const PAGE_LOADING = 'Loading page…';

export function Layout() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="app-header">
        <div className="container app-header-inner">
          <NavLink to="/" className="brand">
            Test Report Dashboard
          </NavLink>
          <nav aria-label="Main">
            <NavLink to="/" end>
              Runs
            </NavLink>
            <NavLink to="/upload">Upload</NavLink>
          </nav>
        </div>
      </header>
      <main id="main" className="container">
        {/* Pages are loaded on demand (see App.tsx); the header stays while one loads. */}
        <Suspense fallback={<Loading label={PAGE_LOADING} />}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
