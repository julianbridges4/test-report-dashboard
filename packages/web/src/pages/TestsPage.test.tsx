import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { page, runDetail, testCase } from '../test/fixtures';
import { api } from '../test/mockApi';
import { currentLocation, renderApp } from '../test/render';
import { parseStatuses } from './TestsPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  getRun: vi.fn(),
  listTests: vi.fn(),
}));

const tests = [
  testCase({ name: 'applies discount code' }),
  testCase({ name: 'adds item', status: 'passed', failureMessage: null, failureType: null, failureDetails: null }),
];

function setup(url = '/runs/run-1/tests') {
  api.getRun.mockResolvedValue(runDetail());
  api.listTests.mockResolvedValue(page(tests));
  return renderApp(url);
}

const lastFilters = () => api.listTests.mock.lastCall?.[1];

describe('Test explorer', () => {
  it('lists the tests of the run', async () => {
    await setup();
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(lastFilters()).toEqual({ statuses: [], suiteId: undefined, q: undefined, limit: 50, offset: 0 });
  });

  it('filters by status and keeps the filter in the URL', async () => {
    const { user } = await setup();
    await user.click(await screen.findByRole('button', { name: /Skipped/ }));

    expect(currentLocation()).toBe('/runs/run-1/tests?status=skipped');
    await waitFor(() => expect(lastFilters()?.statuses).toEqual(['skipped']));
    expect(screen.getByRole('button', { name: /Skipped/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores filters from the URL', async () => {
    await setup('/runs/run-1/tests?status=failed&suite=suite-login&q=session');
    await screen.findByRole('table');

    expect(lastFilters()).toMatchObject({ statuses: ['failed'], suiteId: 'suite-login', q: 'session' });
    expect(screen.getByRole('button', { name: /Failed/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Suite')).toHaveValue('suite-login');
    expect(screen.getByLabelText('Search tests')).toHaveValue('session');
  });

  it('filters by suite', async () => {
    const { user } = await setup();
    await user.selectOptions(await screen.findByLabelText('Suite'), 'LoginTests');
    expect(currentLocation()).toBe('/runs/run-1/tests?suite=suite-login');
    await waitFor(() => expect(lastFilters()?.suiteId).toBe('suite-login'));
  });

  it('searches by name after the user stops typing', async () => {
    const { user } = await setup();
    await user.type(await screen.findByLabelText('Search tests'), 'discount');
    await waitFor(() => expect(currentLocation()).toBe('/runs/run-1/tests?q=discount'));
    await waitFor(() => expect(lastFilters()?.q).toBe('discount'));
  });

  it('expands a failure to show its message and stack trace', async () => {
    const { user } = await setup();
    const toggle = await screen.findByRole('button', { name: 'applies discount code' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('expected total 90 but was 100')).toBeInTheDocument();
    expect(screen.getByLabelText('Stack trace')).toHaveTextContent('CheckoutTests.java:42');
  });

  it('does not offer details for tests without any', async () => {
    await setup();
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'adds item' })).not.toBeInTheDocument();
    expect(screen.getByText('adds item')).toBeInTheDocument();
  });

  it('links each test to its history', async () => {
    await setup();
    expect(await screen.findByRole('link', { name: 'History of applies discount code' })).toHaveAttribute(
      'href',
      '/tests/history?testKey=CheckoutTests%3A%3Aapplies+discount+code',
    );
  });

  it('says when nothing matches', async () => {
    api.getRun.mockResolvedValue(runDetail());
    api.listTests.mockResolvedValue(page([]));
    await renderApp('/runs/run-1/tests?q=zzz');
    expect(await screen.findByText('No tests match these filters.')).toBeInTheDocument();
  });
});

describe('parseStatuses', () => {
  it('keeps known statuses in severity order and drops the rest', () => {
    expect(parseStatuses('passed,bogus,error')).toEqual(['error', 'passed']);
    expect(parseStatuses(null)).toEqual([]);
  });
});
