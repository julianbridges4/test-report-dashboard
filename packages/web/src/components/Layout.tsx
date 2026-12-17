import { NavLink, Outlet } from 'react-router';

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
        <Outlet />
      </main>
    </>
  );
}
