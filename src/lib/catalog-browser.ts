import { CATEGORIES, fetchCategory, getTitle, getYear, type MediaItem } from './tmdb';

import { isKidsProfile } from './profiles';
export type CatalogType = 'movie' | 'tv';
export type SpecializedCollection = 'anime' | 'doramas' | 'novelas';
export type CatalogSort = 'popular' | 'recent' | 'rating' | 'az';
export const catalogGenres = [
  { key:'action', label:'Ação', movie:[28], tv:[10759] },
  { key:'adventure', label:'Aventura', movie:[12], tv:[10759] },
  { key:'animation', label:'Animação', movie:[16], tv:[16] },
  { key:'comedy', label:'Comédia', movie:[35], tv:[35] },
  { key:'crime', label:'Crime', movie:[80], tv:[80] },
  { key:'documentary', label:'Documentário', movie:[99], tv:[99] },
  { key:'drama', label:'Drama', movie:[18], tv:[18] },
  { key:'family', label:'Família', movie:[10751], tv:[10751] },
  { key:'fantasy', label:'Fantasia', movie:[14], tv:[10765] },
  { key:'history', label:'História', movie:[36], tv:[] },
  { key:'horror', label:'Terror', movie:[27], tv:[] },
  { key:'music', label:'Música', movie:[10402], tv:[] },
  { key:'mystery', label:'Mistério', movie:[9648], tv:[9648] },
  { key:'romance', label:'Romance', movie:[10749], tv:[] },
  { key:'scifi', label:'Ficção científica', movie:[878], tv:[10765] },
  { key:'thriller', label:'Suspense', movie:[53], tv:[] },
  { key:'war', label:'Guerra', movie:[10752], tv:[10768] },
  { key:'western', label:'Faroeste', movie:[37], tv:[37] },
  { key:'tvmovie', label:'Filme para TV', movie:[10770], tv:[] },
  { key:'kids', label:'Infantil', movie:[], tv:[10762] },
  { key:'news', label:'Notícias', movie:[], tv:[10763] },
  { key:'reality', label:'Reality', movie:[], tv:[10764] },
  { key:'soap', label:'Novelas', movie:[], tv:[10766] },
  { key:'talk', label:'Talk show', movie:[], tv:[10767] },
];
// TMDB groups action/adventure, science-fiction/fantasy and war/politics for TV.
const specializedGenres: Record<SpecializedCollection,string[]> = {
  anime:['action','comedy','crime','drama','family','mystery','scifi','war','kids'],
  doramas:['action','comedy','crime','family','mystery','scifi','war','western'],
  novelas:['action','comedy','crime','drama','family','mystery','scifi','war'],
};
/** Gêneros liberados no perfil Kids (sem crime, terror, guerra, romance, etc.). */
export const KIDS_GENRE_KEYS = ['animation','adventure','comedy','family','fantasy','scifi','music','kids'];
const kidsOk = (key:string) => !isKidsProfile() || KIDS_GENRE_KEYS.includes(key);
export function genresFor(type: CatalogType | 'all', collection?:SpecializedCollection) {
  if (type === 'all') return catalogGenres.filter(g => kidsOk(g.key));
  return catalogGenres.filter(g => kidsOk(g.key) && g[type].length && (type !== 'tv' || !['adventure','fantasy'].includes(g.key)) && (!collection||specializedGenres[collection].includes(g.key))).map(g => type === 'tv' ? {...g,label:({action:'Ação e aventura',scifi:'Ficção científica e fantasia',war:'Guerra e política'} as Record<string,string>)[g.key] || g.label} : g);
}
export const catalogSorts: {value:CatalogSort;label:string}[] = [{value:'popular',label:'Popularidade'},{value:'recent',label:'Mais recentes'},{value:'rating',label:'Mais bem avaliados'},{value:'az',label:'A–Z'}];
export type CatalogFilters = {type:CatalogType|'all';genre:string;year:string;rating:string;sort:CatalogSort;q:string;collection?:SpecializedCollection};
export type CatalogSource = {type:CatalogType;endpoint:string};
export const MAX_PAGE = 500;
export const BLOCK_PAGES = 8;
// Only the general Acervo is curated; direct title searches and dedicated categories remain discoverable.
export const ACERVO_MIN_VOTES = 30;
const lowRelevanceGenres = [10763, 10764, 10767];

/** TMDB requests pt-BR but can fall back to the original synopsis. Its list response has no translation-language field. */
export function hasPortugueseSynopsis(text: string | undefined) {
  if (!text?.trim()) return false;
  const words = text.toLocaleLowerCase('pt-BR').match(/[a-zà-ú]+/g) || [];
  const pt = new Set(['uma','um','de','do','da','dos','das','no','na','nos','nas','com','para','que','se','seu','sua','seus','suas','não','mas','ele','ela','são','foi','em','ao','aos','pelo','pela','entre','quando','até','mais','também','sobre','vida','história','jovem','após','durante','anos','tenta','tem','mundo']);
  const en = new Set(['the','and','with','his','her','their','from','who','into','when','after','this','that','is','are','was','were','they','she','he','to','of','in','for','but']);
  const es = new Set(['una','uno','del','los','las','con','por','sus','su','ella','ellos','pero','cuando','después','años','esta','este','entre','hacia','donde','sobre','muy','también']);
  const count=(language:Set<string>)=>words.filter(word=>language.has(word)).length;
  const distinct = /\b(?:uma|um|com|da|do|dos|das|na|nos|nas|seu|sua|seus|suas|ele|ela|foi|ao|aos|pelo|pela|jovem|anos)\b|não|são|após|ções?\b/i;
  return words.length >= 5 && distinct.test(text) && count(pt)>=2 && count(pt)>count(en) && count(pt)>count(es);
}
export function readCatalogFilters(params:URLSearchParams, fixedType?:CatalogType,collection?:SpecializedCollection):CatalogFilters {
  const type = collection?'tv':fixedType || (params.get('type') === 'movie' ? 'movie' : params.get('type') === 'tv' ? 'tv' : 'all');
  const genre = params.get('genre') || '';
  const year = params.get('year') || '';
  const rating = params.get('rating') || '';
  const sort = params.get('sort') as CatalogSort;
  return {type, genre: genresFor(type,collection).some(g=>g.key === genre) ? genre : '', year:/^\d{4}$/.test(year) && +year>=1870 && +year<=new Date().getFullYear()+1 ? year : '', rating:['5','6','7','8','9'].includes(rating)?rating:'', sort:catalogSorts.some(s=>s.value===sort)?sort:'popular', q:collection?'':(params.get('q')||'').trim().slice(0,100), ...(collection?{collection}:{})};
}
export function readCatalogRange(params:URLSearchParams) {
  const number = (key:string) => Math.min(MAX_PAGE,Math.max(1,Math.floor(Number(params.get(key)) || 1)));
  const page=number('page');
  return {page,from:Math.min(page,Math.max(number('from'),page-BLOCK_PAGES+1))};
}
export function catalogSources(filters:CatalogFilters, curated=false):CatalogSource[] {
  const types:CatalogType[] = filters.collection?['tv']:filters.type === 'all' ? ['movie','tv'] : [filters.type];
  return types.flatMap(type=>{
    const genre = catalogGenres.find(g=>g.key===filters.genre);
    if (genre && !genre[type].length) return [];
    // Keep every constraint from the existing specialized collections in all rows and filters.
    const params=new URLSearchParams(filters.collection?CATEGORIES[filters.collection].split('?')[1]:'');
    params.set('include_adult','false');
    const kids = isKidsProfile();
    if (kids) {
      // Perfil Kids: filmes só com classificação livre/10 anos (certificação BR) de animação/família; séries só do gênero infantil.
      if (filters.collection === 'novelas') return [];
      if (type === 'movie') { params.set('certification_country','BR'); params.set('certification.lte','10'); params.set('with_genres','16|10751'); }
      else params.set('with_genres', filters.collection === 'anime' ? '16,10762' : '10762');
    }
    if (filters.year) params.set(type==='movie'?'primary_release_year':'first_air_date_year',filters.year);
    if (filters.q&&!filters.collection) {
      params.set('query',filters.q);
      return [{type,endpoint:`search/${type}?${params}`}];
    }
    if(curated && !filters.q && !filters.collection) {
      params.set('vote_count.gte',String(ACERVO_MIN_VOTES));
      if(!filters.rating)params.set('vote_average.gte','6');
      if(type==='tv' && !genre?.tv.some(id=>lowRelevanceGenres.includes(id)))params.set('without_genres',lowRelevanceGenres.join(','));
    }
    params.set('sort_by',filters.sort==='recent'?(type==='movie'?'primary_release_date.desc':'first_air_date.desc'):filters.sort==='rating'?'vote_average.desc':filters.sort==='az'?(type==='movie'?'title.asc':'name.asc'):'popularity.desc');
    if (filters.sort==='rating') params.set('vote_count.gte',String(Math.max(100,Number(params.get('vote_count.gte')||0))));
    if (genre) {
      const base=kids&&type==='movie'?null:params.get('with_genres');
      params.set('with_genres',base?`${base},${genre[type].join('|')}`:genre[type].join('|'));
    }
    if (filters.rating) params.set('vote_average.gte',filters.rating);
    // Novidades are releases that have actually happened, not announced titles.
    if(filters.sort==='recent'&&!filters.year) params.set(type==='movie'?'primary_release_date.lte':'first_air_date.lte',new Date().toISOString().slice(0,10));
    return [{type,endpoint:`discover/${type}?${params}`}];
  });
}
export function categoryShelfSource(type:CatalogType, sort:CatalogSort, genre='',collection?:SpecializedCollection) {
  const source=catalogSources({type,sort,genre,year:'',rating:'',q:'',collection})[0];
  // The editorial row prioritizes recent releases with an established audience;
  // the full Acervo keeps its unrestricted release-date ordering.
  if(sort==='recent'){
    const [path,query]=source.endpoint.split('?');
    const params=new URLSearchParams(query);
    params.set('vote_count.gte',String(Math.max(20,Number(params.get('vote_count.gte')||0))));
    source.endpoint=`${path}?${params}`;
  }
  return source;
}
export const catalogKey = (item:MediaItem) => `${item.media_type}:${item.id}`;
export function normalizeCatalogItems(items:MediaItem[],type:CatalogType) {
  return items.filter(item=>item.poster_path).map(item=>({...item,media_type:type}));
}
export async function fetchCatalogSource(source:CatalogSource,page=1) {
  const data=await fetchCategory(source.endpoint,page);
  return {...data,results:normalizeCatalogItems(data.results,source.type),total_pages:Math.min(MAX_PAGE,Math.max(0,data.total_pages))};
}
export function selectCatalogItems(items:MediaItem[],filters:CatalogFilters,curated=false) {
  const genre=catalogGenres.find(g=>g.key===filters.genre);
  const unique=[...new Map(items.map(item=>[catalogKey(item),item])).values()];
  const filtered=unique.filter(item=> (!filters.year||getYear(item)===filters.year) && (!filters.rating||item.vote_average>=+filters.rating) && (!genre||(!filters.q&&!item.genre_ids)||genre[item.media_type as CatalogType]?.some(id=>item.genre_ids?.includes(id))) && (!curated || !!filters.q || !!filters.collection || (
    !!item.poster_path && (item.vote_count ?? 0)>=ACERVO_MIN_VOTES && item.vote_average>=Number(filters.rating||6) && hasPortugueseSynopsis(item.overview) &&
    (item.media_type!=='tv'||genre?.tv.some(id=>lowRelevanceGenres.includes(id))||!item.genre_ids?.some(id=>lowRelevanceGenres.includes(id)))
  )));
  const compare = filters.sort==='az' ? (a:MediaItem,b:MediaItem)=>getTitle(a).localeCompare(getTitle(b),'pt-BR',{sensitivity:'base'}) : filters.sort==='rating' ? (a:MediaItem,b:MediaItem)=>b.vote_average-a.vote_average : filters.sort==='recent' ? (a:MediaItem,b:MediaItem)=>(b.release_date||b.first_air_date||'').localeCompare(a.release_date||a.first_air_date||'') : (a:MediaItem,b:MediaItem)=>b.popularity-a.popularity;
  return filtered.sort(curated && !filters.q && filters.sort==='popular' ? (a,b)=>b.vote_average-a.vote_average || b.popularity-a.popularity : compare);
}
