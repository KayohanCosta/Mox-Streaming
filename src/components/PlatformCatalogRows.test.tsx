import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PlatformCatalogRows from './PlatformCatalogRows';
import type { ImdbCatalogItem, PlatformId } from '@/lib/catalogs';
import type { MediaItem } from '@/lib/tmdb';

const mock = vi.hoisted(() => ({ list: vi.fn(), resolve: vi.fn() }));
vi.mock('@/lib/catalogs', async original => ({
  ...await original<typeof import('@/lib/catalogs')>(),
  configuredCatalogAdapter: () => ({ list: vi.fn() }),
  getPlatformList: mock.list,
  resolveCatalogItem: mock.resolve,
}));
vi.mock('./ContentRow', () => ({ default: ({ title, items, onRequestMore }: { title: string; items: MediaItem[]; onRequestMore?: () => void }) => <section><h2>{title}</h2><output>{items.length}</output><button onClick={onRequestMore}>Mais: {title}</button></section> }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
it('resolves only a viewport of a visible row, extends on demand and hides a failed row', async () => {
  const observers: { fire: () => void }[] = [];
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      observers.push({ fire: () => callback([{isIntersecting:true} as IntersectionObserverEntry], this as unknown as IntersectionObserver) });
    }
    observe() {} disconnect() {}
  });
  const ids: ImdbCatalogItem[] = Array.from({length: 40}, (_, i) => ({type:'series',imdb_id:`tt${1235000+i}`}));
  mock.list.mockImplementation(async (_adapter, scope, platform: PlatformId) => {
    if (platform === 'dnp') throw new Error('offline');
    expect(scope).toBe('series');
    return ids;
  });
  mock.resolve.mockImplementation(async (item: ImdbCatalogItem) => ({id:Number(item.imdb_id.slice(2)),name:'Título',poster_path:'/poster.jpg',media_type:'tv'}));
  render(<PlatformCatalogRows scope="series" />);
  expect(mock.list).not.toHaveBeenCalled();
  expect(observers).toHaveLength(5);
  act(() => observers[0].fire());
  await screen.findByRole('heading',{name:'Em alta na Netflix'});
  const initial = mock.resolve.mock.calls.length;
  expect(initial).toBeGreaterThan(0); expect(initial).toBeLessThan(ids.length);
  expect(mock.list).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', {name:'Mais: Em alta na Netflix'}));
  await waitFor(() => expect(mock.resolve.mock.calls.length).toBeGreaterThan(initial));
  expect(mock.resolve.mock.calls.length).toBeLessThan(ids.length);
  act(() => observers[1].fire());
  await waitFor(() => expect(mock.list).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole('heading',{name:'Em alta no Disney+'})).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('heading',{name:'Em alta na Netflix'})).toBeInTheDocument();
});
