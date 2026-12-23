import type { MediaItem } from './tmdb';

// Movie and TV IDs occupy different namespaces in TMDB.
export const homeMediaKey = (item: Pick<MediaItem, 'id' | 'media_type' | 'release_date'>) =>
  `${item.media_type === 'movie' || (!item.media_type && item.release_date) ? 'movie' : 'tv'}:${item.id}`;

/** Keep source order, claiming only titles actually rendered in the row. */
export function claimHomeTitles(items: MediaItem[], seen: Set<string>, limit = Infinity, eligible = (item: MediaItem) => Boolean(item.poster_path)): MediaItem[] {
  const selected: MediaItem[] = [];
  for (const item of items) {
    if (selected.length >= limit) break;
    if (item.media_type === 'person' || !eligible(item)) continue;
    const key = homeMediaKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(item);
  }
  return selected;
}
