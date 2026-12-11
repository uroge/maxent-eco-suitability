import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnalysisName } from './AnalysisName';
import { analysisKeys } from './api';

const request = vi.hoisted(() => vi.fn());

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  useAnalysisApi: () => ({ request, json: vi.fn(() => new Promise(() => undefined)) }),
}));

const analysisId = 'an_0123456789abcdef0123456789abcdef';

const analysis = (displayName: string | null) => ({
  analysis: {
    id: analysisId,
    status: 'draft',
    displayName,
    inputRevision: 0,
    configurationRevision: 0,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    expiresAt: '2026-12-03T10:00:00.000Z',
    expiredAt: null,
    queuedAt: null,
    startedAt: null,
    completedAt: null,
    cancelledAt: null,
    failure: null,
    progress: null,
    execution: null,
  },
});

const renderName = (displayName: string | null) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(analysisKeys.analysis(analysisId), analysis(displayName));

  render(
    <QueryClientProvider client={client}>
      <AnalysisName analysisId={analysisId} />
    </QueryClientProvider>
  );

  return client;
};

describe('analysis name', () => {
  beforeEach(() => {
    request.mockReset();
    window.sessionStorage.clear();
  });

  afterEach(cleanup);

  it('invites a name when the analysis has none, instead of showing its ID', () => {
    renderName(null);

    expect(screen.getByRole('button', { name: /Name this analysis/ })).toBeDefined();
    expect(screen.queryByText(analysisId)).toBeNull();
  });

  it('saves a new name on Enter and shows it', async () => {
    request.mockResolvedValue(
      new Response(JSON.stringify(analysis('Lynx lynx — Carpathians')), { status: 200 })
    );
    renderName('Wildcat');

    fireEvent.click(screen.getByRole('button', { name: /Wildcat/ }));
    const input = screen.getByRole('textbox', { name: 'Analysis name' });
    fireEvent.change(input, { target: { value: 'Lynx lynx — Carpathians' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Lynx lynx — Carpathians/ })).toBeDefined()
    );
    const [path, options] = request.mock.calls[0]!;
    expect(path).toBe(`/v1/analyses/${analysisId}`);
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body)).toEqual({ displayName: 'Lynx lynx — Carpathians' });
  });

  it('uses a fresh idempotency key for every save', async () => {
    request.mockImplementation(
      async () => new Response(JSON.stringify(analysis('B')), { status: 200 })
    );
    renderName('A');

    for (const value of ['B', 'C']) {
      fireEvent.click(screen.getByRole('button', { name: /A|B/ }));
      const input = screen.getByRole('textbox', { name: 'Analysis name' });
      fireEvent.change(input, { target: { value } });
      fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull());
    }

    const keys = request.mock.calls.map(([, options]) => options.headers['Idempotency-Key']);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('falls back to the configured species name, set in italic', () => {
    const client = new QueryClient();
    client.setQueryData(analysisKeys.analysis(analysisId), analysis(null));
    client.setQueryData(analysisKeys.configuration(analysisId), {
      mode: 'editable',
      revision: 1,
      configuration: { speciesName: 'Lynx lynx' },
    });
    render(
      <QueryClientProvider client={client}>
        <AnalysisName analysisId={analysisId} />
      </QueryClientProvider>
    );

    expect(screen.getByText('Lynx lynx').tagName).toBe('EM');
  });

  it('cancels editing on Escape without saving', () => {
    renderName('Wildcat');

    fireEvent.click(screen.getByRole('button', { name: /Wildcat/ }));
    const input = screen.getByRole('textbox', { name: 'Analysis name' });
    fireEvent.change(input, { target: { value: 'Something else' } });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.getByRole('button', { name: /Wildcat/ })).toBeDefined();
    expect(request).not.toHaveBeenCalled();
  });

  it('keeps the old name and reports the error when saving fails', async () => {
    request.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: 'CONFLICT', message: 'An expired analysis can no longer be renamed.' },
        }),
        { status: 409 }
      )
    );
    renderName('Wildcat');

    fireEvent.click(screen.getByRole('button', { name: /Wildcat/ }));
    const input = screen.getByRole('textbox', { name: 'Analysis name' });
    fireEvent.change(input, { target: { value: 'Renamed' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByRole('alert')).toBeDefined();
    expect((screen.getByRole('textbox', { name: 'Analysis name' }) as HTMLInputElement).value).toBe(
      'Renamed'
    );
  });
});
