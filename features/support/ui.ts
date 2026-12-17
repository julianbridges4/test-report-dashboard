import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Helpers that find parts of the web app the way a user would: by role,
 * accessible name or label (never by CSS class).
 */

/** The value of one stat tile, e.g. tileValue(page, 'Run totals', 'Passed'). */
export function tileValue(page: Page, group: string, tile: string): Locator {
  return page
    .getByLabel(group, { exact: true })
    .locator('dt', { hasText: new RegExp(`^${escapeRegExp(tile)}$`) })
    .locator('xpath=following-sibling::dd[1]');
}

export function region(page: Page, name: string | RegExp): Locator {
  return page.getByRole('region', { name });
}

/** The data rows of a table: rows that have a row header. */
export function dataRows(scope: Locator): Locator {
  return scope.getByRole('row').filter({ has: scope.page().getByRole('rowheader') });
}

/** The row whose row header has this exact name. */
export function rowFor(scope: Locator, name: string): Locator {
  return scope.getByRole('row').filter({ has: scope.page().getByRole('rowheader', { name, exact: true }) });
}

/**
 * Text of each data row as [rowheader, ...cells], as a screen reader would
 * read it: decorative `aria-hidden` icons (such as a status badge's ✓) are left out.
 */
export async function readRows(scope: Locator): Promise<string[][]> {
  return dataRows(scope).evaluateAll((rows) =>
    rows.map((row) =>
      Array.from(row.querySelectorAll('th, td'), (cell) => {
        const copy = cell.cloneNode(true) as Element;
        copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
        return (copy.textContent ?? '').trim();
      }),
    ),
  );
}

export function runHistory(page: Page): Locator {
  return region(page, 'Run history');
}

export function testResults(page: Page): Locator {
  return region(page, 'Test results');
}

/** The trend chart's table view, opened if it is still collapsed. */
export async function trendTable(page: Page): Promise<Locator> {
  const figure = page.getByRole('figure', { name: /^Failing tests in/ });
  await expect(figure).toBeVisible();
  const details = figure.locator('details');
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) {
    await figure.getByText('Show the chart as a table').click();
  }
  return figure.getByRole('table');
}

export function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
