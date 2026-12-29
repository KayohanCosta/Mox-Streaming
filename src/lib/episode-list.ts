import type { Episode } from './tmdb';
import type { EpisodeSource } from './redecanais';

// TMDB provides calendar dates, not broadcast times. Use the Brazilian
// calendar day rather than UTC (which rolls over earlier in the evening).
function releaseDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined;
}

// Keep released metadata, or an explicitly observed episode source when
// metadata is incomplete. Never reintroduce a scheduled future episode.
export function completeEpisodeList(metadata: Episode[], sources: EpisodeSource[] = [], season: number, seasonCount: number, now = new Date()): Episode[] {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(now);
  const matched = new Set(sources.filter(source => source.season === season || (source.season === null && season === 1 && seasonCount === 1)).map(source => source.episode));
  const known = new Set(metadata.map(episode => episode.episode_number));
  const result = new Map<number, Episode>();
  for (const episode of metadata) {
    const date = releaseDate(episode.air_date);
    if (date ? date <= today : matched.has(episode.episode_number)) result.set(episode.episode_number, episode);
  }
  for (const number of matched) {
    if (known.has(number)) continue;
    result.set(number, { id: -number, episode_number: number, name: `Episódio ${number}`, overview: '', still_path: null, vote_average: 0 });
  }
  return [...result.values()].sort((a,b) => a.episode_number - b.episode_number);
}
