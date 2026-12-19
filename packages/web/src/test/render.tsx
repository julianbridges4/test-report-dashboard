import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, expect } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import { PAGE_LOADING } from '../components/Layout';

/** Shows the current URL so tests can assert navigation. */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

/**
 * Pages are lazy-loaded (see App.tsx). The first import of them is slow in
 * jsdom (the chart library is large): from 1 s to over 5 s on a busy machine.
 * Awaiting it inside the first test made that test time out at random, so
 * every test file that uses this helper awaits it in a beforeAll hook with
 * its own generous timeout. Each test then keeps the default 5 s limit for its
 * own work, and navigations between pages resolve at once.
 */
const PAGE_IMPORT_TIMEOUT_MS = 60_000;

beforeAll(async () => {
  await Promise.all([
    import('../pages/RunsPage'),
    import('../pages/UploadPage'),
    import('../pages/RunDetailPage'),
    import('../pages/TestsPage'),
    import('../pages/TestHistoryPage'),
  ]);
}, PAGE_IMPORT_TIMEOUT_MS);

/**
 * Renders the whole app at `url` with an in-memory router, and resolves once
 * the route's page has replaced the "Loading page…" fallback. The page may
 * still be loading its data, exactly as before lazy loading.
 */
export async function renderApp(url: string) {
  const user = userEvent.setup();
  const result = render(
    <MemoryRouter initialEntries={[url]}>
      <App />
      <LocationProbe />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.queryByText(PAGE_LOADING)).not.toBeInTheDocument());
  return { user, ...result };
}

export function currentLocation(): string {
  return document.querySelector('[data-testid="location"]')?.textContent ?? '';
}
