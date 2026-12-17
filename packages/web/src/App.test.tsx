import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { page } from './test/fixtures';
import { api } from './test/mockApi';
import { currentLocation, renderApp } from './test/render';

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  listRuns: vi.fn(),
}));

describe('App', () => {
  it('has a main navigation with Runs and Upload', async () => {
    api.listRuns.mockResolvedValue(page([]));
    const { user } = await renderApp('/');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toHaveTextContent('Runs');

    await user.click(screen.getByRole('link', { name: 'Upload' }));
    // The Upload page is lazy-loaded, so the navigation finishes asynchronously.
    await waitFor(() => expect(currentLocation()).toBe('/upload'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upload results' })).toBeInTheDocument();
  });

  it('shows a not-found page for unknown URLs', async () => {
    await renderApp('/nope');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
