import { afterEach, expect, it, vi } from 'vitest';
import { fetchCinemaAvailability } from './tmdb';
afterEach(() => vi.unstubAllGlobals());
it('checks all regional cinema catalog pages with shared caching and does not label future movies', async () => {
 const request = vi.fn(async (url:string) => {
  const page=Number(new URL(url).searchParams.get('page'));
  return {ok:true,json:async()=>({total_pages:3,results:page===1?[{id:100,release_date:'2000-01-01'}]:page===2?[{id:200,release_date:'2001-01-01'}]:[{id:300,release_date:'2999-01-01'}]})};
 });
 vi.stubGlobal('fetch',request);
 expect(await fetchCinemaAvailability(100)).toBe(true);
 expect(request).toHaveBeenCalledTimes(1);
 expect(await fetchCinemaAvailability(200)).toBe(true);
 expect(await fetchCinemaAvailability(300)).toBe(false);
 expect(await fetchCinemaAvailability(999)).toBe(false);
 expect(request).toHaveBeenCalledTimes(3);
 expect(request.mock.calls.every(([url])=>new URL(url).searchParams.get('region')==='BR')).toBe(true);
});
