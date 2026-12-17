import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api/client';
import { history } from '../test/fixtures';
import { api } from '../test/mockApi';
import { renderApp } from '../test/render';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  getTestHistory: vi.fn(),
}));

const url = '/tests/history?testKey=LoginTests%3A%3Arejects+expired+session';

describe('Test history page', () => {
  it('loads the history of the test in the URL', async () => {
    api.getTestHistory.mockResolvedValue(history());
    await renderApp(url);
    expect(await screen.findByRole('heading', { level: 1, name: /rejects expired session/ })).toBeInTheDocument();
    expect(api.getTestHistory).toHaveBeenCalledWith('LoginTests::rejects expired session', 50, expect.any(AbortSignal));
  });

  it('shows statuses from oldest to newest in the status strip', async () => {
    api.getTestHistory.mockResolvedValue(history());
    await renderApp(url);
    const strip = await screen.findByRole('list', { name: /Status per run/ });
    expect(within(strip).getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual([
      'run 1: Passed',
      'run 2: Failed',
      'run 3: Passed',
      'run 4: Failed',
    ]);
  });

  it('summarises pass rate, runs seen, last failure and flakiness', async () => {
    api.getTestHistory.mockResolvedValue(history());
    await renderApp(url);
    const summary = await screen.findByLabelText('Test history summary');
    const value = (label: string) => within(summary).getByText(label).nextElementSibling as HTMLElement;
    expect(value('Pass rate')).toHaveTextContent('50%');
    expect(value('Runs seen')).toHaveTextContent('4');
    expect(within(value('Last failure')).getByRole('link', { name: 'run 4' })).toHaveAttribute('href', '/runs/run-4');
    expect(screen.getByText('Flaky', { selector: '.flaky-badge' })).toBeInTheDocument();
  });

  it('does not flag a stable test', async () => {
    api.getTestHistory.mockResolvedValue(
      history({ stats: { runsSeen: 4, passRate: 1, lastFailure: null, flaky: false } }),
    );
    await renderApp(url);
    const summary = await screen.findByLabelText('Test history summary');
    expect(within(summary).getByText('Never')).toBeInTheDocument();
    expect(document.querySelector('.flaky-badge')).toBeNull();
  });

  it('lists every result with a link back to its run', async () => {
    api.getTestHistory.mockResolvedValue(history());
    await renderApp(url);
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    expect(within(rows[0]!).getByRole('link', { name: 'run 4' })).toHaveAttribute('href', '/runs/run-4');
  });

  it('shows a not-found message for an unknown test', async () => {
    api.getTestHistory.mockRejectedValue(new ApiRequestError(404, 'NOT_FOUND', 'No test with key No::such found'));
    await renderApp('/tests/history?testKey=No%3A%3Asuch');
    expect(await screen.findByRole('heading', { name: 'Test not found' })).toBeInTheDocument();
  });

  it('asks for a test when no key is given', async () => {
    await renderApp('/tests/history');
    expect(screen.getByText(/No test selected/)).toBeInTheDocument();
  });
});
