import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ContinueWatchingRow, { timeLeft } from './ContinueWatchingRow';
import type { WatchProgressItem } from '@/hooks/useWatchProgress';

const removeWatchProgress = vi.fn();
vi.mock('@/lib/tmdb', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/tmdb')>()), fetchTitleLogo: () => Promise.resolve('https://image.tmdb.org/t/p/w300/logo.png') }));
vi.mock('@/hooks/useWatchProgress', async importOriginal => ({ ...(await importOriginal<typeof import('@/hooks/useWatchProgress')>()), removeWatchProgress: (...a: unknown[]) => removeWatchProgress(...a) }));
beforeEach(() => { localStorage.clear(); removeWatchProgress.mockReset(); });
afterEach(cleanup);

const item = (over: Partial<WatchProgressItem>): WatchProgressItem => ({ id: 1, type: 'movie', title: 'Duna', poster_path: null, backdrop_path: '/b.jpg', progress: 40, currentTime: 3600, duration: 9000, updatedAt: 2, ...over });

it('shows the remaining time and progress of what the viewer was watching', () => {
  render(<MemoryRouter><ContinueWatchingRow items={[item({}), item({ id: 2, type: 'tv', title: 'Dexter', season: 2, episode: 5, progress: 10, currentTime: 300, duration: 3000, updatedAt: 1 })]} /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: /Continuar assistindo/ })).toBeInTheDocument();
  expect(screen.getByText('Restam 1 h 30 min')).toBeInTheDocument();
  expect(screen.getByText('T2 · E5')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Continuar Duna/ })).toHaveAttribute('href', '/details/movie/1?resume=1');
  expect(screen.getByRole('progressbar', { name: 'Progresso de Duna' })).toHaveAttribute('aria-valuenow', '40');
});

it('hides finished titles, renders nothing when empty and removes an entry', () => {
  const { container, rerender } = render(<MemoryRouter><ContinueWatchingRow items={[item({ completed: true })]} /></MemoryRouter>);
  expect(container).toBeEmptyDOMElement();
  rerender(<MemoryRouter><ContinueWatchingRow items={[item({})]} /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Remover Duna de continuar assistindo' }));
  expect(removeWatchProgress).toHaveBeenCalledWith(1, 'movie');
});

it('formats the time left', () => { expect(timeLeft(30)).toBe('1 min'); expect(timeLeft(2700)).toBe('45 min'); expect(timeLeft(5400)).toBe('1 h 30 min'); });

it('puts the title logo on the thumbnail when TMDB has one', async () => {
  const { container } = render(<MemoryRouter><ContinueWatchingRow items={[item({})]} /></MemoryRouter>);
  await waitFor(() => expect(container.querySelector('img.cw-logo')).toHaveAttribute('src', 'https://image.tmdb.org/t/p/w300/logo.png'));
  expect(container.querySelector('.cw-title')).toBeNull();
});
