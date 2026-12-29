import { fetchCategory, fetchWatchProviders, type Provider } from './tmdb';

export const STREAMING_PLATFORMS = [
  { slug: 'netflix', label: 'Netflix', names: /^netflix(?: (?:standard )?with ads)?$/i },
  { slug: 'primevideo', label: 'Prime Video', names: /^(?:amazon )?prime video(?: with ads)?$/i },
  { slug: 'appletv', label: 'Apple TV+', names: /^apple tv(?:\+| plus)?$/i },
  { slug: 'disneyplus', label: 'Disney+', names: /^disney(?:\+| plus)(?: with ads)?$/i },
  { slug: 'hbomax', label: 'HBO Max', names: /^(?:hbo max|max)(?: with ads)?$/i },
  { slug: 'globoplay', label: 'Globoplay', names: /^globoplay(?: (?:with ads|com anúncios|premium))?$/i },
  { slug: 'clarotv', label: 'Claro TV+', names: /^claro\s*tv\s*(?:\+|plus)$/i },
] as const;
export type StreamingPlatform = typeof STREAMING_PLATFORMS[number];
export type StreamingType = 'movie' | 'tv';
export type StreamingSort = 'popular' | 'rating' | 'recent';
export const streamingPlatform = (slug?: string) => STREAMING_PLATFORMS.find(platform => platform.slug === slug);
export const platformPath = (platform: StreamingPlatform) => '/category/' + platform.slug;
export const platformLogo = (platform: StreamingPlatform) => '/platforms/' + platform.slug + '.svg';

export function platformProviders(platform: StreamingPlatform, entries: Provider[]) {
  return entries.filter(provider => platform.names.test(provider.provider_name.trim()));
}

/** Availability metadata only, not a playback or subscription integration. */
export async function fetchPlatformCatalog(platform: StreamingPlatform, type: StreamingType, page = 1, sort: StreamingSort = 'popular') {
  const entries = await fetchWatchProviders(type);
  const exact = platformProviders(platform, entries);
  // Claro Video is listed under its own name; don't silently label it Claro TV+.
  const related = !exact.length && platform.slug === 'clarotv';
  const providers = related ? entries.filter(p => /^claro v[ií]deo$/i.test(p.provider_name.trim())) : exact;
  if (!providers.length) return { results: [], total_pages: 0, unavailable: true, related: false };
  const params = new URLSearchParams({
    watch_region: 'BR',
    with_watch_providers: [...new Set(providers.map(p => p.provider_id))].join('|'),
    with_watch_monetization_types: 'flatrate|ads|free',
    sort_by: sort === 'rating' ? 'vote_average.desc' : sort === 'recent' ? (type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc') : 'popularity.desc',
    include_adult: 'false',
  });
  if (sort === 'rating') params.set('vote_count.gte', type === 'movie' ? '80' : '30');
  if (sort === 'recent') {
    const dateField = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    params.set(dateField + '.lte', new Date().toISOString().slice(0, 10));
  }
  const data = await fetchCategory('discover/' + type + '?' + params, page);
  return { ...data, results: data.results.map(item => ({ ...item, media_type: type })), unavailable: false, related };
}
