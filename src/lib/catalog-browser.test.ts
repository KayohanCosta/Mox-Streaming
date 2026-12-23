import { expect,it } from 'vitest';
import { catalogSources,categoryShelfSource,genresFor,readCatalogFilters,readCatalogRange,selectCatalogItems,hasPortugueseSynopsis, type SpecializedCollection } from './catalog-browser';
import type {MediaItem} from './tmdb';
const base={poster_path:'/p.jpg',backdrop_path:null,overview:'',popularity:1,release_date:'2025-01-01'};
it('curates only Acervo browsing, honors explicit genres and preserves direct search',()=>{
 const filters=readCatalogFilters(new URLSearchParams());
 const entries:MediaItem[]=[{...base,id:1,media_type:'movie',title:'Filme',vote_count:100,vote_average:8,overview:'Uma jovem encontra um novo caminho em sua vida.'},{...base,id:2,media_type:'tv',name:'Notícias',genre_ids:[10763],vote_count:200,vote_average:9,overview:'Uma série sobre os fatos que mudaram o mundo.'},{...base,id:3,media_type:'movie',title:'Poucos votos',vote_count:1,vote_average:10,overview:'Uma história sobre a vida de um jovem.'},{...base,id:4,media_type:'movie',title:'English',vote_count:60,vote_average:8,overview:'A young woman and her friends travel to the city.'},{...base,id:5,media_type:'movie',title:'Sem pôster',poster_path:null,vote_count:60,vote_average:9,overview:'Uma história de amizade que muda sua vida.'}];
 expect(selectCatalogItems(entries,filters,true).map(i=>i.id)).toEqual([1]);
 expect(catalogSources(filters,true)[1].endpoint).toContain('without_genres=10763%2C10764%2C10767');
 expect(catalogSources(filters,true)[0].endpoint).toContain('vote_count.gte=30');
 expect(selectCatalogItems(entries,{...filters,q:'English'},true)).toHaveLength(5);
 expect(hasPortugueseSynopsis('Una joven que viaja con sus amigos por toda la ciudad.')).toBe(false);
 expect(catalogSources({...filters,type:'tv',genre:'news'},true)[0].endpoint).not.toContain('without_genres');
});
it('uses the correct discover genres and year/date fields for both media types',()=>{
 const sources=catalogSources(readCatalogFilters(new URLSearchParams('genre=action&year=2025&rating=8&sort=recent')));
 expect(sources.map(s=>s.type)).toEqual(['movie','tv']);
 expect(sources[0].endpoint).toContain('with_genres=28');expect(sources[0].endpoint).toContain('primary_release_year=2025');
 expect(sources[1].endpoint).toContain('with_genres=10759');expect(sources[1].endpoint).toContain('first_air_date_year=2025');
 expect(sources.every(s=>s.endpoint.includes('vote_average.gte=8'))).toBe(true);
 expect(genresFor('tv').find(g=>g.key==='action')?.label).toBe('Ação e aventura');
});
it('uses the typed search API, filters real metadata, keeps distinct types and sorts loaded results',()=>{
 const filters=readCatalogFilters(new URLSearchParams('q=teste&genre=drama&rating=7&sort=az'));
 const entries:MediaItem[]=[{...base,id:1,title:'Zulu',media_type:'movie',vote_average:8,genre_ids:[18]},{...base,id:1,name:'Árvore',media_type:'tv',vote_average:9,genre_ids:[18]},{...base,id:2,title:'B',media_type:'movie',vote_average:5,genre_ids:[18]},{...base,id:3,title:'C',media_type:'movie',vote_average:9,genre_ids:[35]}];
 expect(catalogSources(filters).map(s=>s.endpoint)).toEqual(['search/movie?include_adult=false&query=teste','search/tv?include_adult=false&query=teste']);
 expect(selectCatalogItems([...entries,entries[0]],filters).map(i=>i.title||i.name)).toEqual(['Árvore','Zulu']);
});
it('bounds a crafted URL to one block and drops unsupported filters',()=>{
 expect(readCatalogRange(new URLSearchParams('page=99999'))).toEqual({page:500,from:493});
 expect(readCatalogFilters(new URLSearchParams('type=tv&genre=horror&year=garbage&rating=12&sort=invalid'))).toEqual({type:'tv',genre:'',year:'',rating:'',sort:'popular',q:''});
});

it.each([
 ['anime','16','with_keywords','210024|222243','100'],
 ['doramas','18','with_original_language','ko|ja|zh','50'],
 ['novelas','10766','with_origin_country','BR','20'],
] as const)('keeps the %s collection constraints on the hero, every sort and filtered grids',(collection,baseGenre,scopeKey,scopeValue,minVotes)=>{
 const filters=readCatalogFilters(new URLSearchParams('type=movie&genre=comedy&rating=8&year=2025&sort=az&q=wrong'), 'tv',collection as SpecializedCollection);
 expect(filters.type).toBe('tv');expect(filters.q).toBe('');
 const grid=catalogSources(filters)[0];
 expect(grid.endpoint.startsWith('discover/tv?')).toBe(true);
 const params=new URLSearchParams(grid.endpoint.split('?')[1]);
 expect(params.get('with_genres')).toBe(`${baseGenre},35`);expect(params.get(scopeKey)).toBe(scopeValue);expect(params.get('first_air_date_year')).toBe('2025');expect(params.get('vote_average.gte')).toBe('8');
 for(const sort of ['popular','recent','rating','az'] as const){
   const shelf=new URLSearchParams(categoryShelfSource('tv',sort,'',collection).endpoint.split('?')[1]);
   expect(shelf.get('with_genres')).toBe(baseGenre);expect(shelf.get(scopeKey)).toBe(scopeValue);expect(Number(shelf.get('vote_count.gte'))).toBeGreaterThanOrEqual(Number(minVotes));
   if(collection==='doramas')expect(shelf.get('without_genres')).toBe('16');
   if(collection==='novelas')expect(shelf.get('without_keywords')).toBe('210024|222243');
 }
});
