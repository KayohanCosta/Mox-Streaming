import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import MediaCard from '@/components/MediaCard';
import HeroBanner from '@/components/HeroBanner';
import ContentRow from '@/components/ContentRow';
import useNearViewport from '@/hooks/useNearViewport';
import CatalogNotice from '@/components/CatalogNotice';
import { SkeletonCards } from '@/components/CatalogSkeleton';
import { fetchPlatformCatalog, platformLogo, type StreamingPlatform, type StreamingType, type StreamingSort } from '@/lib/streaming-platforms';
import { focusWithoutScroll, revealRemoteControl } from '@/lib/tv-navigation';
import { setPageMetadata } from '@/lib/page-metadata';
import './CatalogBrowser.css';
import './StreamingPlatformPage.css';

function PlatformGrid({ platform, type, sort = 'popular' }: {platform: StreamingPlatform; type: StreamingType; sort?: StreamingSort}) {
  const title = type === 'movie' ? 'Filmes' : 'Séries';
  const section = useRef<HTMLElement>(null);
  const moreFocus = useRef<Set<number> | null>(null);
  const query = useInfiniteQuery({
    queryKey: ['streaming-platform', platform.slug, type, sort],
    queryFn: ({pageParam}) => fetchPlatformCatalog(platform, type, pageParam, sort),
    initialPageParam: 1,
    getNextPageParam: (last, _, page) => page < Math.min(last.total_pages, 500) ? page + 1 : undefined,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const items = [...new Map(query.data?.pages.flatMap(page => page.results).map(item => [item.id, item]) ?? []).values()];
  const unavailable = query.data?.pages[0]?.unavailable;
  const related = query.data?.pages[0]?.related;
  useEffect(() => {
    if (query.isFetchingNextPage || !moreFocus.current) return;
    const prior = moreFocus.current; moreFocus.current = null;
    if (query.isError || (document.activeElement !== document.body && !document.activeElement?.closest('.platform-load-more'))) return;
    const next = items.find(item => !prior.has(item.id));
    const card = next && section.current?.querySelector<HTMLElement>(`a[href="/details/${type}/${next.id}"]`);
    if (card) { focusWithoutScroll(card); revealRemoteControl(card); }
  }, [query.isFetchingNextPage, query.isError, items, type]);
  return <section ref={section} className="catalog-results platform-grid" aria-label={title}>
    <div className="catalog-results-heading"><h2>{title}<span className="heading-dot">.</span></h2></div>
    {related && <p className="platform-empty">Catálogo Claro Video, serviço relacionado à Claro TV+. A oferta completa da Claro TV+ não está identificada na base.</p>}
    {query.isError && <CatalogNotice onRetry={() => { if(query.isFetchNextPageError) void query.fetchNextPage(); else void query.refetch(); }}>Não foi possível carregar este catálogo.</CatalogNotice>}
    <div className="media-grid catalog-poster-grid" aria-busy={query.isPending || query.isFetchingNextPage}>
      {items.map(item => <MediaCard key={item.id} item={item} type={type} showSeasons={type === 'tv'}/>)}
      {(query.isPending || query.isFetchingNextPage) && <SkeletonCards count={items.length ? 6 : 12}/>}
    </div>
    {!items.length && !query.isPending && !query.isError && <div className="platform-empty">{unavailable ? 'O serviço não está identificado nesta categoria do catálogo brasileiro.' : 'Nenhum título disponível nesta seleção.'}</div>}
    {query.hasNextPage && <div className="load-more platform-load-more"><button type="button" aria-disabled={query.isFetchingNextPage} onClick={() => {
      if (query.isFetchingNextPage) return;
      if (document.documentElement.dataset.input === 'remote' || document.documentElement.classList.contains('tv-mode')) moreFocus.current = new Set(items.map(item=>item.id));
      void query.fetchNextPage();
    }}>{query.isFetchingNextPage ? 'Carregando mais…' : 'Carregar mais'} <ChevronRight size={18}/></button></div>}
  </section>;
}

function usePlatformShelf(platform: StreamingPlatform, type: StreamingType, sort: StreamingSort, enabled = true) {
  return useQuery({
    queryKey: ['streaming-platform-shelf', platform.slug, type, sort],
    queryFn: () => fetchPlatformCatalog(platform, type, 1, sort),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

function PlatformShelf({ platform, type, sort, title }: { platform: StreamingPlatform; type: StreamingType; sort: StreamingSort; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref, true, 450);
  const query = usePlatformShelf(platform, type, sort, near);
  const items = query.data?.results.filter(item => item.poster_path) ?? [];
  const browseHref = `?tipo=${type === 'movie' ? 'filmes' : 'series'}&view=grid&sort=${sort}`;
  return <div ref={ref} className="platform-shelf">
    {query.isError && <CatalogNotice onRetry={() => void query.refetch()}>Não conseguimos carregar esta seleção.</CatalogNotice>}
    <ContentRow title={title} items={items} mediaType={type === 'movie' ? 'filme' : 'serie'} isLoading={!near || query.isPending} showSeasons={type === 'tv'} browseHref={browseHref}/>
  </div>;
}

function PlatformHome({platform, selected}: {platform: StreamingPlatform; selected: 'todos' | 'filmes' | 'series'}) {
  const showMovies = selected !== 'series', showSeries = selected !== 'filmes';
  const movies = usePlatformShelf(platform, 'movie', 'popular', showMovies);
  const series = usePlatformShelf(platform, 'tv', 'popular', showSeries);
  const movieItems = showMovies ? movies.data?.results ?? [] : [];
  const seriesItems = showSeries ? series.data?.results ?? [] : [];
  const highlights = [...movieItems, ...seriesItems].filter(item => item.backdrop_path).sort((a,b) => b.popularity-a.popularity).slice(0,5);
  const loading = (showMovies && movies.isPending) || (showSeries && series.isPending);
  const unavailable = (!showMovies || movies.data?.unavailable) && (!showSeries || series.data?.unavailable);
  const related = (showMovies && movies.data?.related) || (showSeries && series.data?.related);
  return <div className="platform-home-content">
    {related && <p className="platform-availability-note">A base identifica Claro Video, não a oferta completa da Claro TV+.</p>}
    {(showMovies && movies.isError || showSeries && series.isError) && <div className="platform-availability-note"><CatalogNotice onRetry={() => { if(showMovies) void movies.refetch(); if(showSeries) void series.refetch(); }}>Alguns títulos não carregaram.</CatalogNotice></div>}
    {unavailable ? <p className="platform-availability-note">O catálogo deste serviço não está identificado na base brasileira para esta seleção.</p> : <>
      {(loading || highlights.length > 0) && <HeroBanner items={highlights} isLoading={loading && !highlights.length}/>}
      <div className="platform-shelves">
        {showMovies && <ContentRow title={`Top filmes ${platform.label}`} items={movieItems.filter(item => item.poster_path).slice(0,10)} mediaType="filme" isLoading={movies.isPending} browseHref="?tipo=filmes&view=grid&sort=popular"/>}
        {showSeries && <ContentRow title={`Séries em alta ${platform.label}`} items={seriesItems.filter(item => item.poster_path).slice(0,12)} mediaType="serie" isLoading={series.isPending} showSeasons browseHref="?tipo=series&view=grid&sort=popular"/>}
        {showMovies && !movies.data?.unavailable && <PlatformShelf platform={platform} type="movie" sort="rating" title={`Filmes mais bem avaliados · ${platform.label}`}/>}
        {showSeries && !series.data?.unavailable && <PlatformShelf platform={platform} type="tv" sort="rating" title={`Séries mais bem avaliadas · ${platform.label}`}/>}
        {showMovies && !movies.data?.unavailable && <PlatformShelf platform={platform} type="movie" sort="recent" title="Filmes recentes"/>}
        {showSeries && !series.data?.unavailable && <PlatformShelf platform={platform} type="tv" sort="recent" title="Séries recentes"/>}
      </div>
    </>}
  </div>;
}

export default function StreamingPlatformPage({platform}: {platform: StreamingPlatform}) {
  const [params, setParams] = useSearchParams();
  const type = params.get('tipo');
  const selected = type === 'filmes' || type === 'series' ? type : 'todos';
  const grid = params.get('view') === 'grid';
  const requestedSort = params.get('sort');
  const sort = requestedSort === 'rating' || requestedSort === 'recent' ? requestedSort : 'popular';
  useEffect(() => { setPageMetadata(platform.label, '/category/' + platform.slug); }, [platform]);
  return <div className="premium-home min-h-screen bg-background platform-page">
    <Navbar/>
    <main className="catalog-library platform-library">
      <header className="catalog-library-header platform-library-header"><div>
        <h1><img className="platform-page-logo" src={platformLogo(platform)} alt={platform.label}/></h1>
        <p>Catálogo disponível no Brasil, segundo o TMDB e JustWatch.</p>
      </div></header>
      <div className="category-genre-track platform-tabs" role="group" aria-label="Tipo de conteúdo">
        {[['todos','Todos'],['filmes','Filmes'],['series','Séries']].map(([value,label]) => <button key={value} type="button" data-tv-initial-focus={value==='todos'?'':undefined} aria-pressed={selected===value && !grid} onClick={() => {
          setParams(value==='todos' ? {} : {tipo:value});
        }}>{label}</button>)}
      </div>
      {grid ? <>
        <button className="platform-back-shelves" type="button" onClick={() => setParams(selected === 'todos' ? {} : {tipo:selected})}>Voltar às coleções</button>
        {selected !== 'series' && <PlatformGrid key={platform.slug+'movie'+sort} platform={platform} type="movie" sort={sort}/>}
        {selected !== 'filmes' && <PlatformGrid key={platform.slug+'tv'+sort} platform={platform} type="tv" sort={sort}/>}
      </> : <PlatformHome key={platform.slug+selected} platform={platform} selected={selected}/>}
    </main>
    <SiteFooter/>
  </div>;
}
