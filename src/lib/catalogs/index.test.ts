import { afterEach, expect, it, vi } from 'vitest';
import { CATALOG_TTL, createStremioAdapter, createTopStreamingAdapter, getPlatformList, resolveCatalogItem, type CatalogAdapter } from './index';

const response = (data: unknown) => ({ ok: true, json: async () => data });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('reads only IMDb IDs of the requested kind, removes duplicates and ignores addon artwork', async () => {
  const request = vi.fn().mockResolvedValue(response({ metas: [
    { id: 'tt1234501', type: 'movie', poster: 'external' },
    { imdb_id: 'tt1234502', id: 'other', type: 'movie' },
    { id: 'tt1234501' }, { id: 'tt1234503', type: 'series' }, { id: 'invalid' }, null,
  ] }));
  vi.stubGlobal('fetch', request);
  const adapter = createStremioAdapter('https://catalog.example.test/');
  const expected = [{ imdb_id: 'tt1234501', type: 'movie' }, { imdb_id: 'tt1234502', type: 'movie' }];
  expect(await adapter.list('movie', 'nfx')).toEqual(expected);
  expect(await adapter.list('movie', 'nfx')).toEqual(expected);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith('https://catalog.example.test/catalog/movie/nfx.json', expect.objectContaining({ mode: 'cors', credentials: 'omit' }));
});

it('coalesces requests, expires six-hour lists and retries failures', async () => {
  vi.useFakeTimers();
  const request = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue(response({ metas: [{id:'tt1234510'}] }));
  vi.stubGlobal('fetch', request);
  const adapter = createStremioAdapter('https://cache.example.test');
  await expect(adapter.list('series','hbm')).rejects.toThrow('Catalog unavailable');
  await Promise.all([adapter.list('series','hbm'), adapter.list('series','hbm')]);
  expect(request).toHaveBeenCalledTimes(2);
  vi.setSystemTime(Date.now() + CATALOG_TTL + 1);
  await adapter.list('series','hbm');
  expect(request).toHaveBeenCalledTimes(3);
});

it('aborts a stalled catalog and never uses stale or invented results', async () => {
  vi.useFakeTimers();
  const fetcher = vi.fn((_url, {signal}) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  }));
  vi.stubGlobal('fetch', fetcher);
  const promise = createStremioAdapter('https://slow.example.test', 50).list('movie','amp');
  const rejected = expect(promise).rejects.toThrow('aborted');
  await vi.advanceTimersByTimeAsync(51);
  await rejected;
});

it('alternates movie and series ranks on Home, keeps the category type and resolves only when asked', async () => {
  const list = vi.fn(async (type: 'movie'|'series') => [{imdb_id:type==='movie'?'tt1234520':'tt1234521', type}]);
  const adapter: CatalogAdapter = {list};
  expect(await getPlatformList(adapter,'all','dnp')).toEqual([{imdb_id:'tt1234520',type:'movie'}, {imdb_id:'tt1234521',type:'series'}]);
  list.mockClear();
  const series = await getPlatformList(adapter,'series','dnp');
  expect(list).toHaveBeenCalledExactlyOnceWith('series','dnp');
  const request = vi.fn().mockResolvedValue(response({ movie_results: [{id:100,poster_path:'/movie.jpg'}], tv_results:[{id:200,poster_path:'/series.jpg',name:'Título TMDB'}] }));
  vi.stubGlobal('fetch', request);
  expect(request).not.toHaveBeenCalled();
  expect(await resolveCatalogItem(series[0])).toMatchObject({id:200,media_type:'tv',name:'Título TMDB'});
  await resolveCatalogItem(series[0]);
  expect(request).toHaveBeenCalledTimes(1);
  const url = new URL(request.mock.calls[0][0]);
  expect(url.pathname).toBe('/3/find/tt1234521');
  expect(url.searchParams.get('external_source')).toBe('imdb_id');
  expect(url.searchParams.get('language')).toBe('pt-BR');
});

it("maps a configured Brazilian TOP Streaming manifest to the platform ranking", async () => {
 const request=vi.fn().mockResolvedValue(response({metas:[{id:"tt1234589",type:"series"}]}));
 vi.stubGlobal("fetch",request);
 const root="https://top-streaming.stream/00000000-0000-0000-0000-000000000001/";
 const adapter=createTopStreamingAdapter(root+"manifest.json");
 expect(adapter.platforms?.length).toBe(8);
 expect(await adapter.list("series","hbm")).toEqual([{imdb_id:"tt1234589",type:"series"}]);
 expect(request).toHaveBeenCalledWith(root+"catalog/series/hbo-max-series-brazil.json",expect.objectContaining({credentials:"omit"}));
});
