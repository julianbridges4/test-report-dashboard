import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api/client';
import { page, runDetail, testCase } from '../test/fixtures';
import { api } from '../test/mockApi';
import { renderApp } from '../test/render';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  getRun: vi.fn(),
  listTests: vi.fn(),
}));

const failures = [
  testCase({ name: 'charges saved card', status: 'error', failureMessage: 'NullPointerException' }),
  testCase({ name: 'applies discount code', status: 'failed' }),
  testCase({ name: 'rejects expired session', status: 'failed', suiteName: 'LoginTests', classname: 'LoginTests', failureMessage: 'got 200' }),
];

describe('Run detail page', () => {
  it('shows the run totals', async () => {
    api.getRun.mockResolvedValue(runDetail());
    api.listTests.mockResolvedValue(page(failures));
    await renderApp('/runs/run-1');

    const totals = await screen.findByLabelText('Run totals');
    const value = (label: string) => within(totals).getByText(label).nextElementSibling?.textContent;
    expect(['Total', 'Passed', 'Failed', 'Errors', 'Skipped'].map(value)).toEqual(['10', '6', '2', '1', '1']);
    expect(screen.getByRole('heading', { level: 1, name: 'build 2' })).toBeInTheDocument();
  });

  it('lists failing tests first, with status shown as text', async () => {
    api.getRun.mockResolvedValue(runDetail());
    api.listTests.mockResolvedValue(page(failures));
    await renderApp('/runs/run-1');

    const table = await screen.findByRole('table', { name: 'Failing tests' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => Array.from(r.querySelectorAll('th, td'), (c) => c.textContent).slice(0, 3))).toEqual([
      ['!Error', 'charges saved card', 'CheckoutTests'],
      ['✕Failed', 'applies discount code', 'CheckoutTests'],
      ['✕Failed', 'rejects expired session', 'LoginTests'],
    ]);
    expect(api.listTests).toHaveBeenCalledWith('run-1', { statuses: ['error', 'failed'], limit: 50 }, expect.any(AbortSignal));
  });

  it('says so when all tests passed', async () => {
    api.getRun.mockResolvedValue(runDetail({ tests: 5, passed: 5, failed: 0, errors: 0, skipped: 0, passRate: 1 }));
    api.listTests.mockResolvedValue(page([]));
    await renderApp('/runs/run-1');
    expect(await screen.findByText('All tests passed.')).toBeInTheDocument();
  });

  it('links suites to the explorer and raw reports to their download', async () => {
    api.getRun.mockResolvedValue(runDetail());
    api.listTests.mockResolvedValue(page(failures));
    await renderApp('/runs/run-1');

    expect(await screen.findByRole('link', { name: 'LoginTests' })).toHaveAttribute('href', '/runs/run-1/tests?suite=suite-login');
    const download = screen.getByRole('link', { name: 'mixed_results.xml' });
    expect(download).toHaveAttribute('href', '/api/runs/run-1/raw?reportId=report-1');
    expect(download).toHaveAttribute('download', 'mixed_results.xml');
  });

  it('links each failing test to its history', async () => {
    api.getRun.mockResolvedValue(runDetail());
    api.listTests.mockResolvedValue(page(failures));
    await renderApp('/runs/run-1');
    expect(await screen.findByRole('link', { name: 'rejects expired session' })).toHaveAttribute(
      'href',
      '/tests/history?testKey=LoginTests%3A%3Arejects+expired+session',
    );
  });

  it('shows a not-found page for an unknown run', async () => {
    api.getRun.mockRejectedValue(new ApiRequestError(404, 'NOT_FOUND', 'Run nope not found'));
    api.listTests.mockRejectedValue(new ApiRequestError(404, 'NOT_FOUND', 'Run nope not found'));
    await renderApp('/runs/nope');
    expect(await screen.findByRole('heading', { name: 'Run not found' })).toBeInTheDocument();
  });
});
