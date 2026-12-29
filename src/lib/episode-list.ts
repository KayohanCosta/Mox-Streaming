import type { Episode } from './tmdb';

// TMDB provides calendar dates, not broadcast times. Use the Brazilian
// calendar day rather than UTC (which rolls over earlier in the evening).
function releaseDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : undefined;
}

/** Only episodes with a confirmed release date up to today, in broadcast order. */
export function releasedEpisodes(metadata: Episode[], now = new Date()): Episode[] {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(now);
  return metadata
    .filter(episode => { const date = releaseDate(episode.air_date); return !!date && date <= today; })
    .sort((a, b) => a.episode_number - b.episode_number);
}
