import type { MediaItem } from './tmdb';

const typeOf = (item: MediaItem) => item.media_type || (item.release_date ? 'movie' : 'tv');
const keyOf = (item: MediaItem) => `${typeOf(item)}:${item.id}`;
const usable = (item: MediaItem) => Boolean(item.backdrop_path && (item.title || item.name));

/** Three regional cinema picks and two trending series, without duplicate titles. */
export function selectHomeHighlights(nowPlaying: MediaItem[], trending: MediaItem[]): MediaItem[] {
  const movies = nowPlaying.filter(usable);
  const series = trending.filter(item => typeOf(item) === 'tv' && usable(item))
    .sort((a, b) => Number(Boolean(b.overview?.trim())) - Number(Boolean(a.overview?.trim())));
  const chosen: MediaItem[] = [];
  const seen = new Set<string>();
  function add(item?: MediaItem) {
    if (item && chosen.length < 5 && !seen.has(keyOf(item))) {
      seen.add(keyOf(item));
      chosen.push(item);
    }
  }
  // Preserve the source ranking within each type, with variety across slides.
  for (let i = 0; i < 3; i++) {
    add(movies[i]);
    if (i < 2) add(series[i]);
  }
  movies.forEach(add);
  trending.filter(usable).forEach(add);
  return chosen;
}
