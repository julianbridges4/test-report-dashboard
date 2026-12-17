import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { run } from '../test/fixtures';
import { Pagination } from './Pagination';
import { SegmentedBar } from './SegmentedBar';
import { StatusBadge } from './StatusBadge';
import { StatusStrip } from './StatusStrip';
import { TrendChart, toTrendData } from './TrendChart';

describe('StatusBadge', () => {
  it.each([
    ['passed', 'Passed'],
    ['failed', 'Failed'],
    ['error', 'Error'],
    ['skipped', 'Skipped'],
  ] as const)('shows %s as the text "%s", not by color alone', (status, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe('SegmentedBar', () => {
  it('describes every non-empty part with its count and share', () => {
    render(<SegmentedBar totals={{ tests: 10, passed: 6, failed: 2, errors: 0, skipped: 2 }} />);
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Results by status. Passed: 6 (60%), Failed: 2 (20%), Skipped: 2 (20%)',
    );
  });

  it('prints counts only in blocks wide enough for them', () => {
    const { container } = render(<SegmentedBar totals={{ tests: 100, passed: 96, failed: 4, errors: 0, skipped: 0 }} />);
    const blocks = container.querySelectorAll('.segment');
    expect(blocks[0]).toHaveTextContent('96');
    expect(blocks[1]).toHaveTextContent('');
  });

  it('renders nothing for a run without tests', () => {
    const { container } = render(<SegmentedBar totals={{ tests: 0, passed: 0, failed: 0, errors: 0, skipped: 0 }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('StatusStrip', () => {
  it('lists one linked cell per run in the given order', () => {
    render(
      <MemoryRouter>
        <StatusStrip
          cells={[
            { runId: 'r1', runName: 'run 1', status: 'passed' },
            { runId: 'r2', runName: 'run 2', status: 'failed' },
          ]}
        />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.getAttribute('aria-label'))).toEqual(['run 1: Passed', 'run 2: Failed']);
    expect(links[1]).toHaveAttribute('href', '/runs/r2');
  });
});

describe('TrendChart', () => {
  const runs = [
    run({ id: 'b', label: 'build 2', createdAt: '2026-12-02T00:00:00.000Z' }),
    run({ id: 'a', label: 'build 1', createdAt: '2026-12-01T00:00:00.000Z', tests: 5, passed: 5, failed: 0, errors: 0, skipped: 0, passRate: 1 }),
  ];

  it('orders runs oldest first', () => {
    expect(toTrendData(runs).map((d) => d.name)).toEqual(['build 1', 'build 2']);
  });

  it('has a heading, a legend and a table view with the same numbers', () => {
    render(
      <MemoryRouter>
        <TrendChart runs={runs} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Failing tests in the last 2 runs' })).toBeInTheDocument();
    const table = screen.getByRole('table', { hidden: true });
    const rows = within(table).getAllByRole('row', { hidden: true }).slice(1);
    const cells = rows.map((r) => Array.from(r.querySelectorAll('th, td'), (c) => c.textContent));
    expect(cells).toEqual([
      ['build 1', '5', '5', '0', '0', '0', '100%'],
      ['build 2', '10', '6', '2', '1', '1', '67%'],
    ]);
  });

  it('says so when none of the runs has failing tests', () => {
    render(
      <MemoryRouter>
        <TrendChart runs={[runs[1]!]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('No failing tests in the last run.')).toBeInTheDocument();
  });

  it('renders nothing without runs', () => {
    const { container } = render(
      <MemoryRouter>
        <TrendChart runs={[]} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Pagination', () => {
  it('shows the range and pages forward and back', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn();
    render(<Pagination offset={20} limit={20} total={45} noun="runs" onPage={onPage} />);

    expect(screen.getByText('21–40 of 45 runs')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(onPage.mock.calls).toEqual([[40], [0]]);
  });

  it('disables buttons at the ends', () => {
    render(<Pagination offset={0} limit={20} total={5} noun="runs" onPage={() => {}} />);
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
