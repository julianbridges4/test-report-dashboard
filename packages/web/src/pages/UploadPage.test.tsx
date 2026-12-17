import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../api/client';
import { run } from '../test/fixtures';
import { api } from '../test/mockApi';
import { currentLocation, renderApp } from '../test/render';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  uploadRun: vi.fn(),
}));

const xml = (name: string) => new File(['<testsuite/>'], name, { type: 'application/xml' });

describe('Upload page', () => {
  it('cannot submit without a file', async () => {
    await renderApp('/upload');
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  it('uploads the selected files with a label and opens the new run', async () => {
    api.uploadRun.mockResolvedValue(run({ id: 'new-run' }));
    const { user } = await renderApp('/upload');

    await user.upload(screen.getByLabelText('JUnit XML files'), [xml('a.xml'), xml('b.xml')]);
    await user.type(screen.getByLabelText('Label (optional)'), 'nightly #42');
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() => expect(currentLocation()).toBe('/runs/new-run'));
    const [files, label] = api.uploadRun.mock.calls[0]!;
    expect(files.map((f) => f.name)).toEqual(['a.xml', 'b.xml']);
    expect(label).toBe('nightly #42');
  });

  it('lists selected files and lets the user remove one', async () => {
    const { user } = await renderApp('/upload');
    await user.upload(screen.getByLabelText('JUnit XML files'), [xml('a.xml'), xml('b.xml')]);

    await user.click(screen.getByRole('button', { name: 'Remove a.xml' }));

    const list = screen.getByRole('list', { name: 'Selected files' });
    expect(list).toHaveTextContent('b.xml');
    expect(list).not.toHaveTextContent('a.xml');
  });

  it('shows a server error next to the file it is about and stays on the page', async () => {
    api.uploadRun.mockRejectedValue(
      new ApiRequestError(400, 'MALFORMED_XML', "broken.xml is not well-formed XML: Unclosed tag 'testsuite'. (line 1)"),
    );
    const { user } = await renderApp('/upload');
    await user.upload(screen.getByLabelText('JUnit XML files'), [xml('good.xml'), xml('broken.xml')]);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('broken.xml is not well-formed XML');
    expect(alert.closest('li')).toHaveTextContent('broken.xml');
    expect(currentLocation()).toBe('/upload');
    expect(screen.getByRole('button', { name: 'Upload' })).toBeEnabled();
  });

  it('shows errors that are not about one file above the button', async () => {
    api.uploadRun.mockRejectedValue(new ApiRequestError(0, 'NETWORK_ERROR', 'Could not reach the server.'));
    const { user } = await renderApp('/upload');
    await user.upload(screen.getByLabelText('JUnit XML files'), [xml('a.xml')]);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not reach the server.');
    expect(alert.closest('li')).toBeNull();
  });
});
