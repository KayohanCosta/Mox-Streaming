import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { fetchVideos, fetchOriginalTrailer } from '@/lib/tmdb';
import { useTitleTrailer } from './useTitleTrailer';

vi.mock('@/lib/tmdb', async original => ({ ...await original<typeof import('@/lib/tmdb')>(), fetchVideos: vi.fn(), fetchOriginalTrailer: vi.fn(async () => null) }));
it('does not invent a trailer when there is no confirmed Portuguese result', async () => {
  vi.mocked(fetchVideos).mockResolvedValueOnce([]);
  const { result } = renderHook(() => useTitleTrailer('278', 'movie'));
  expect(result.current.status).toBe('loading');
  await waitFor(() => expect(result.current.status).toBe('missing'));
  expect(result.current.key).toBeNull();
});

it('exposes the official international trailer only if Portuguese options are missing', async () => {
  vi.mocked(fetchVideos).mockResolvedValueOnce([]);
  vi.mocked(fetchOriginalTrailer).mockResolvedValueOnce({key:'official-key',version:'original'});
  const {result} = renderHook(() => useTitleTrailer('279','movie'));
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current).toMatchObject({key:'official-key',version:'original'});
});
