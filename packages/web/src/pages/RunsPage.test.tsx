import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { page, run } from '../test/fixtures';
import { api } from '../test/mockApi';
import { currentLocation, renderApp } from '../test/render';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  listRuns: vi.fn(),
}));

const build1 = run({ id: 'r1', label: 'build 1', createdAt: '2026-12-01T00:00:00.000Z', tests: 5, passed: 5, failed: 0, errors: 0, skipped: 0, passRate: 1 });
const build2 = run({ id: 'r2', label: 'build 2', createdAt: '2026-12-02T00:00:00.000Z' });

function historyTable() {
  const section = screen.getByRole('region', { name: 'Run history' });
  return within(section).getByRole('table');
}

describe('Runs page', () => {
  it('guides the user to upload when there are no runs', async () => {
    api.listRuns.mockResolvedValue(page([]));
    await renderApp('/');

    expect(await screen.findByRole('heading', { name: 'No runs yet' })).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Upload results' });
    expect(links.every((l) => l.getAttribute('href') === '/upload')).toBe(true);
  });

  it('lists runs as the API returns them (newest first) with totals and pass rate', async () => {
    api.listRuns.mockResolvedValue(page([build2, build1]));
    await renderApp('/');

    const rows = within(await waitFor(historyTable)).getAllByRole('row').slice(1);
    const cells = rows.map((r) => Array.from(r.querySelectorAll('th, td'), (c) => c.textContent));
    expect(cells.map((c) => [c[0], ...c.slice(2, 8)])).toEqual([
      ['build 2', '10', '6', '2', '1', '1', '67%'],
      ['build 1', '5', '5', '0', '0', '0', '100%'],
    ]);
  });

  it('shows the trend chart for recent runs', async () => {
    api.listRuns.mockResolvedValue(page([build2, build1]));
    await renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Failing tests in the last 2 runs' })).toBeInTheDocument();
    expect(api.listRuns).toHaveBeenCalledWith({ limit: 30 }, expect.any(AbortSignal));
  });

  it('opens a run from the history', async () => {
    api.listRuns.mockResolvedValue(page([build2]));
    const { user } = await renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'build 2' }));
    // The run page is lazy-loaded, so the navigation finishes asynchronously.
    await waitFor(() => expect(currentLocation()).toBe('/runs/r2'));
  });

  it('pages through the history with the page in the URL', async () => {
    api.listRuns.mockImplementation(async ({ limit, offset = 0 }) =>
      page(limit === 30 ? [build2] : [build2], { total: 25, limit, offset }),
    );
    const { user } = await renderApp('/');

    expect(await screen.findByText('1–20 of 25 runs')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('21–25 of 25 runs')).toBeInTheDocument();
    expect(currentLocation()).toBe('/?page=2');
    expect(api.listRuns).toHaveBeenLastCalledWith({ limit: 20, offset: 20 }, expect.any(AbortSignal));
  });

  it('shows an error when the API fails', async () => {
    api.listRuns.mockRejectedValue(new Error('Could not reach the server.'));
    await renderApp('/');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server.');
  });
});
