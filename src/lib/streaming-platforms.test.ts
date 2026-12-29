import { beforeEach, expect, it, vi } from 'vitest';
import { fetchCategory, fetchWatchProviders } from './tmdb';
import { fetchPlatformCatalog, platformProviders, streamingPlatform, STREAMING_PLATFORMS, platformPath } from './streaming-platforms';

vi.mock('./tmdb', () => ({ fetchCategory: vi.fn(), fetchWatchProviders: vi.fn(), posterUrl: vi.fn() }));
const provider = (provider_id: number, provider_name: string) => ({ provider_id, provider_name, logo_path: '/logo.png' });
beforeEach(() => vi.clearAllMocks());

it('defines seven unique streaming routes and keeps Amazon channels and stores separate', () => {
  expect(new Set(STREAMING_PLATFORMS.map(platformPath)).size).toBe(7);
  expect(platformProviders(streamingPlatform('primevideo')!, [provider(1,'Amazon Prime Video'), provider(2,'HBO Max Amazon Channel'),provider(3,'Amazon Video')]).map(p=>p.provider_id)).toEqual([1]);
  expect(platformProviders(streamingPlatform('appletv')!, [provider(1,'Apple TV+'),provider(2,'Apple TV Store')]).map(p=>p.provider_id)).toEqual([1]);
});

it('uses the real Brazilian provider IDs, excludes rental and purchase, and preserves pagination', async () => {
  vi.mocked(fetchWatchProviders).mockResolvedValue([provider(8,'Netflix'),provider(1796,'Netflix Standard with Ads'),provider(9,'Amazon Prime Video')]);
  vi.mocked(fetchCategory).mockResolvedValue({results:[],total_pages:5});
  await fetchPlatformCatalog(streamingPlatform('netflix')!, 'tv', 2);
  const [endpoint,page] = vi.mocked(fetchCategory).mock.calls[0];
  const params = new URLSearchParams(endpoint.split('?')[1]);
  expect(endpoint).toMatch(/^discover\/tv\?/);
  expect(params.get('watch_region')).toBe('BR');
  expect(params.get('with_watch_providers')).toBe('8|1796');
  expect(params.get('with_watch_monetization_types')).toBe('flatrate|ads|free');
  expect(page).toBe(2);
});

it('never substitutes unrelated popular titles and labels the Claro Video fallback', async () => {
  vi.mocked(fetchWatchProviders).mockResolvedValue([provider(167,'Claro video')]);
  vi.mocked(fetchCategory).mockResolvedValue({results:[],total_pages:1});
  expect((await fetchPlatformCatalog(streamingPlatform('globoplay')!, 'movie')).unavailable).toBe(true);
  expect(fetchCategory).not.toHaveBeenCalled();
  const result = await fetchPlatformCatalog(streamingPlatform('clarotv')!, 'movie');
  expect(result.related).toBe(true);
  expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('with_watch_providers=167'),1);
});

it('requests provider-scoped rating and recent shelves instead of sorting a single page locally', async () => {
  vi.mocked(fetchWatchProviders).mockResolvedValue([provider(8,'Netflix')]);
  vi.mocked(fetchCategory).mockResolvedValue({results:[],total_pages:1});
  const netflix = streamingPlatform('netflix')!;
  await fetchPlatformCatalog(netflix, 'movie', 1, 'rating');
  await fetchPlatformCatalog(netflix, 'tv', 1, 'recent');
  const rating = new URLSearchParams(vi.mocked(fetchCategory).mock.calls[0][0].split('?')[1]);
  const recent = new URLSearchParams(vi.mocked(fetchCategory).mock.calls[1][0].split('?')[1]);
  expect(rating.get('sort_by')).toBe('vote_average.desc');
  expect(rating.get('vote_count.gte')).toBe('80');
  expect(recent.get('sort_by')).toBe('first_air_date.desc');
  expect(recent.get('first_air_date.lte')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(recent.get('with_watch_providers')).toBe('8');
});
