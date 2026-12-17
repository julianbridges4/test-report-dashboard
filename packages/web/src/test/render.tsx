import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import { App } from '../App';
import { PAGE_LOADING } from '../components/Layout';

/** Shows the current URL so tests can assert navigation. */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

/**
 * Pages are lazy-loaded (see App.tsx). Importing them up front, with no
 * timeout, means the first import (slow in jsdom, the chart library is large)
 * never eats into a test's own waits, and later navigations resolve at once.
 */
const pagesLoaded = Promise.all([
  import('../pages/RunsPage'),
  import('../pages/UploadPage'),
  import('../pages/RunDetailPage'),
  import('../pages/TestsPage'),
  import('../pages/TestHistoryPage'),
]);

/**
 * Renders the whole app at `url` with an in-memory router, and resolves once
 * the route's page has replaced the "Loading page…" fallback. The page may
 * still be loading its data, exactly as before lazy loading.
 */
export async function renderApp(url: string) {
  await pagesLoaded;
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
