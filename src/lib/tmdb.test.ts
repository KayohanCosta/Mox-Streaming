import {afterEach,expect,it,vi} from 'vitest';
import {fetchDetails, fetchVideos, selectTrailerKey, fetchNowPlayingBrazil, type VideoResult} from './tmdb';
afterEach(()=>vi.unstubAllGlobals());
it('reuses metadata across repeated navigation and coalesces simultaneous requests',async()=>{const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:881001})});vi.stubGlobal('fetch',fetcher);const [a,b]=await Promise.all([fetchDetails(881001,'movie'),fetchDetails(881001,'movie')]);expect(a.id).toBe(881001);expect(b.id).toBe(881001);await fetchDetails(881001,'movie');expect(fetcher).toHaveBeenCalledTimes(1);});
it('does not cache a failed metadata lookup',async()=>{const fetcher=vi.fn().mockResolvedValueOnce({ok:false,status:503}).mockResolvedValueOnce({ok:true,json:async()=>({id:881002})});vi.stubGlobal('fetch',fetcher);await expect(fetchDetails(881002,'movie')).rejects.toThrow('503');expect((await fetchDetails(881002,'movie')).id).toBe(881002);expect(fetcher).toHaveBeenCalledTimes(2);});

const video = (key: string, fields: Partial<VideoResult> = {}): VideoResult => ({
 id: key, key, name: 'Trailer oficial', site: 'YouTube', type: 'Trailer', iso_639_1: 'pt', iso_3166_1: 'BR', official: true, ...fields,
});

it('prioritizes a dubbed Portuguese trailer over subtitled, foreign and unrelated videos', () => {
 expect(selectTrailerKey([
  video('english', {iso_639_1:'en'}),
  video('subtitles', {name:'Trailer Legendado'}),
  video('clip', {type:'Clip'}),
  video('pt', {iso_3166_1:'PT'}),
  video('plain'),
  video('dubbed', {name:'Trailer oficial dublado'}),
 ])).toBe('dubbed');
 expect(selectTrailerKey([video('en',{iso_639_1:'en'}), video('unknown',{iso_639_1:undefined}), video('subtitles',{name:'Trailer com legendas'})])).toBe('subtitles');
});

it('fetches Brazilian Portuguese trailers without requesting other languages when suitable', async () => {
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({results:[video('en',{iso_639_1:'en'}),video('br',{name:'Trailer dublado'})]})});
 vi.stubGlobal('fetch',fetcher);
 expect(selectTrailerKey(await fetchVideos(881003,'movie'))).toBe('br');
 expect(fetcher).toHaveBeenCalledTimes(1);
 expect(fetcher.mock.calls[0][0]).toContain('language=pt-BR');
});

it('tries Portuguese from Portugal rather than English when a series lacks a Brazilian trailer', async () => {
 const fetcher=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({results:[video('subtitled',{name:'Trailer legendado'})]})}).mockResolvedValueOnce({ok:true,json:async()=>({results:[video('pt',{iso_3166_1:'PT',name:'Trailer dobrado'})]})});
 vi.stubGlobal('fetch',fetcher);
 expect(selectTrailerKey(await fetchVideos(881004,'tv'))).toBe('pt');
 expect(fetcher.mock.calls.map(([url])=>new URL(url).searchParams.get('language'))).toEqual(['pt-BR','pt-PT']);
});

it('returns no trailer for titles that have only non-Portuguese video metadata', async () => {
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({results:[video('en',{iso_639_1:'en'})]})});
 vi.stubGlobal('fetch',fetcher);
 expect(await fetchVideos(881005,'tv')).toEqual([]);
 expect(fetcher.mock.calls.map(([url])=>new URL(url).searchParams.get('language'))).toEqual(['pt-BR','pt-PT']);
});

it('chooses a Portuguese-subtitled trailer over unlabelled Portuguese video, including original audio metadata', () => {
 expect(selectTrailerKey([
  video('plain'), video('english-subtitles',{iso_639_1:'en',name:'Trailer with English subtitles'}),
  video('br-subtitles',{iso_639_1:'en',name:'Trailer oficial legendado'}),
  video('wrong',{name:'Trailer legendado em inglês'}),
 ])).toBe('br-subtitles');
 expect(selectTrailerKey([video('english',{name:'Trailer with subtitles',iso_639_1:'en'})])).toBeNull();
});

it('uses the Brazilian subtitled trailer if Portugal has no dubbed result or the fallback fails', async () => {
 const fetcher=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({results:[video('sub-br',{name:'Trailer legendado'})]})}).mockRejectedValueOnce(new Error('offline'));
 vi.stubGlobal('fetch',fetcher);
 expect(selectTrailerKey(await fetchVideos(881006,'movie'))).toBe('sub-br');
 expect(fetcher).toHaveBeenCalledTimes(2);
});

it('requests the Brazilian theatrical catalog and excludes future releases or entries without posters', async () => {
 const recent=new Date(Date.now()-10*86_400_000).toISOString().slice(0,10);
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({results:[
  {id:1,release_date:recent,poster_path:'/poster'},
  {id:2,release_date:'2999-01-01',poster_path:'/poster'},
  {id:3,release_date:'2000-01-01',poster_path:null},
 ]})});
 vi.stubGlobal('fetch',fetcher);
 expect(await fetchNowPlayingBrazil()).toEqual([{id:1,release_date:recent,poster_path:'/poster',media_type:'movie'}]);
 const url=new URL(fetcher.mock.calls[0][0]);
 expect(url.pathname).toBe('/3/movie/now_playing');expect(url.searchParams.get('region')).toBe('BR');
});
