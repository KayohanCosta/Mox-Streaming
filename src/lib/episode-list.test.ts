import { expect, it } from 'vitest';
import { releasedEpisodes } from './episode-list';
import type { Episode } from './tmdb';

const first: Episode = { id: 1, episode_number: 1, name: 'Nome do TMDB', overview: 'Sinopse', still_path: null, vote_average: 8, air_date: '2026-12-20' };
const now = new Date('2026-12-29T17:00:00Z');

it('shows released episodes and hides scheduled or undated ones', () => {
  const metadata = [first, ...['2026-12-29', '2027-01-03', '2027-01-10', undefined].map((air_date, i) => ({ ...first, id: i + 2, episode_number: i + 2, air_date }))];
  expect(releasedEpisodes(metadata, now).map(e => e.episode_number)).toEqual([1, 2]);
});
it('sorts episodes and ignores invalid dates', () => {
  const metadata = [{ ...first, id: 2, episode_number: 2 }, first, { ...first, id: 3, episode_number: 3, air_date: '2026-02-31' }];
  expect(releasedEpisodes(metadata, now).map(e => e.episode_number)).toEqual([1, 2]);
});
it('does not release tomorrow episodes early at UTC midnight', () => {
  const episode = { ...first, air_date: '2026-12-30' };
  expect(releasedEpisodes([episode], new Date('2026-12-30T01:30:00Z'))).toEqual([]);
  expect(releasedEpisodes([episode], new Date('2026-12-30T03:00:00Z'))).toEqual([episode]);
});
