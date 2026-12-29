import PlatformCatalogRows from '@/components/PlatformCatalogRows';
import { useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Grid2X2 } from 'lucide-react';
import HeroBanner from '@/components/HeroBanner';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import ContentRow from '@/components/ContentRow';
import CatalogNotice from '@/components/CatalogNotice';
import CatalogResults from '@/components/CatalogResults';
import CatalogFilterBar from '@/components/CatalogFilterBar';
import { useCatalogShelf } from '@/hooks/useCatalogBrowser';
import useNearViewport from '@/hooks/useNearViewport';
import { revealHomeShelfCard } from '@/lib/home-shelf';
import { categoryShelfSource, genresFor, readCatalogFilters, readCatalogRange, type CatalogFilters, type CatalogSource, type CatalogType, type SpecializedCollection } from '@/lib/catalog-browser';
import { isKidsProfile } from '@/lib/profiles';
import './CatalogBrowser.css';

const visitedShelves=new Set<string>();
function CategoryShelf({title,source,lazy=false,browseHref}:{title:string;source:CatalogSource;lazy?:boolean;browseHref?:string}){
  const ref=useRef<HTMLDivElement>(null);
  const near=useNearViewport(ref,lazy,600);
  const enabled=!lazy||near||visitedShelves.has(source.endpoint);
  if(enabled)visitedShelves.add(source.endpoint);
  const {items,loading,error,retry}=useCatalogShelf(source,enabled);
  return <div ref={ref} className="category-shelf">{error&&<div className="category-shelf-notice"><CatalogNotice onRetry={retry}>Não conseguimos carregar {title.toLocaleLowerCase('pt-BR')}.</CatalogNotice></div>}<ContentRow title={title} items={items} isLoading={loading} mediaType={source.type==='movie'?'filme':'serie'} showSeasons={source.type==='tv'} browseHref={browseHref}/></div>;
}
function writeFilters(params:URLSearchParams,filters:CatalogFilters){
  const next=new URLSearchParams(params);
  ['genre','year','rating','sort','q','page','from'].forEach(key=>next.delete(key));
  if(filters.genre)next.set('genre',filters.genre);
  if(filters.year)next.set('year',filters.year);
  if(filters.rating)next.set('rating',filters.rating);
  if(filters.sort!=='popular')next.set('sort',filters.sort);
  next.set('view','grid');
  return next;
}
const collectionCopy:Record<SpecializedCollection,{label:string;all:string}>={anime:{label:'Animes',all:'Todos os animes'},doramas:{label:'Doramas',all:'Todos os doramas'},novelas:{label:'Novelas',all:'Todas as novelas'}};
export default function StreamingCategoryPage({type,collection}:{type:CatalogType;collection?:SpecializedCollection}){
  const [params,setParams]=useSearchParams();
  const filters=readCatalogFilters(params,type,collection);
  const {from,page}=readCatalogRange(params);
  const label=collection?collectionCopy[collection].label:type==='movie'?'Filmes':'Séries';
  const genres=genresFor(type,collection);
  const grid=params.get('view')==='grid'||!!(filters.genre||filters.year||filters.rating||filters.sort!=='popular'||params.has('page'));
  // The generic trending feed cannot enforce language, country or keyword constraints.
  // Popularity inside the existing collection powers its hero and "Em alta" row.
  const kids=isKidsProfile();
  const trending=useCatalogShelf(collection||kids?categoryShelfSource(type,'popular','',collection):{type,endpoint:`trending/${type}/week?include_adult=false`});
  const hero=trending.items.filter(item=>item.backdrop_path).slice(0,5);
  const clear=()=>{const next=new URLSearchParams(params);['view','genre','year','rating','sort','q','page','from'].forEach(key=>next.delete(key));setParams(next);};
  const change=(next:CatalogFilters)=>setParams(writeFilters(params,next));
  const more=(nextPage:number,nextFrom:number)=>{const next=new URLSearchParams(params);next.set('view','grid');next.set('page',String(nextPage));if(nextFrom>1)next.set('from',String(nextFrom));else next.delete('from');setParams(next);};
  return <div className="premium-home streaming-category min-h-screen bg-background"><Navbar/><div className="home-top-space" aria-hidden="true"/>
    <main>
      {trending.loading||hero.length?<HeroBanner items={hero} isLoading={trending.loading&&!hero.length}/>:<section className="cinema-hero category-hero-empty"><div><h1>{label}</h1><p>Explore o catálogo de {label.toLocaleLowerCase('pt-BR')}.</p></div>{trending.error&&<CatalogNotice onRetry={trending.retry}>Não conseguimos carregar os destaques.</CatalogNotice>}</section>}
      <section className="category-discovery" aria-label={`Gêneros de ${label.toLocaleLowerCase('pt-BR')}`}>
        <div className="category-discovery-heading"><h2>{label}<span className="heading-dot">.</span></h2>{!kids&&<Link to={`/acervo?type=${type}`} className="category-link">Abrir Acervo <ArrowUpRight size={17}/></Link>}</div>
        <div className="category-genre-track scrollbar-hide" data-home-shelf onFocusCapture={e=>revealHomeShelfCard(e.target)}><button type="button" data-tv-initial-focus aria-pressed={!grid} onClick={clear}>Todos</button><button type="button" aria-pressed={grid&&!filters.genre} onClick={()=>change({...filters,genre:''})}><Grid2X2 size={17} aria-hidden="true"/> Ver todos</button>{genres.map(g=><button key={g.key} type="button" aria-pressed={filters.genre===g.key} onClick={()=>change({...filters,genre:g.key})}>{g.label}</button>)}</div>
      </section>
      {grid?<div className="category-grid-wrap"><CatalogFilterBar filters={filters} fixedType onChange={change} onClear={clear}/><CatalogResults filters={filters} page={page} from={from} onMore={more} onClear={clear} showSeasons={type==='tv'} title={genres.find(g=>g.key===filters.genre)?.label||(collection?collectionCopy[collection].all:type==='movie'?'Todos os filmes':'Todas as séries')}/></div>:<div className="category-shelves">
        {trending.error&&<div className="category-shelf-notice"><CatalogNotice onRetry={trending.retry}>Não conseguimos carregar os títulos em alta.</CatalogNotice></div>}
        <ContentRow title="Em alta" items={trending.items} mediaType={type==='movie'?'filme':'serie'} isLoading={trending.loading} showSeasons={type==='tv'}/>
        <CategoryShelf title="Novidades" source={categoryShelfSource(type,'recent','',collection)}/>
        <CategoryShelf title="Mais bem avaliados" source={categoryShelfSource(type,'rating','',collection)}/>
        {!collection&&!kids&&<PlatformCatalogRows scope={type==='movie'?'movie':'series'}/>}
        {genres.map(genre=><CategoryShelf key={genre.key} title={genre.label} source={categoryShelfSource(type,'popular',genre.key,collection)} browseHref={`?${writeFilters(params,{...filters,genre:genre.key})}`} lazy/>)}
      </div>}
    </main><SiteFooter/></div>;
}
