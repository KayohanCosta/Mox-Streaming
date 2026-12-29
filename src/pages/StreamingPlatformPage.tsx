import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import MediaCard from '@/components/MediaCard';
import CatalogNotice from '@/components/CatalogNotice';
import { SkeletonCards } from '@/components/CatalogSkeleton';
import { fetchPlatformCatalog, type StreamingPlatform, type StreamingType } from '@/lib/streaming-platforms';
import { focusWithoutScroll, revealRemoteControl } from '@/lib/tv-navigation';
import { setPageMetadata } from '@/lib/page-metadata';
import './CatalogBrowser.css';
import './StreamingPlatformPage.css';

function PlatformGrid({ platform, type }: {platform: StreamingPlatform; type: StreamingType}) {
  const title = type === 'movie' ? 'Filmes' : 'Séries';
  const section = useRef<HTMLElement>(null);
  const moreFocus = useRef<Set<number> | null>(null);
  const query = useInfiniteQuery({
    queryKey: ['streaming-platform', platform.slug, type],
    queryFn: ({pageParam}) => fetchPlatformCatalog(platform, type, pageParam),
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

export default function StreamingPlatformPage({platform}: {platform: StreamingPlatform}) {
  const [params, setParams] = useSearchParams();
  const type = params.get('tipo');
  const selected = type === 'filmes' || type === 'series' ? type : 'todos';
  useEffect(() => { setPageMetadata(platform.label, '/category/' + platform.slug); }, [platform]);
  return <div className="min-h-screen bg-background">
    <Navbar/>
    <main className="catalog-library platform-library">
      <header className="catalog-library-header platform-library-header"><div>
        <h1>{platform.label}</h1>
        <p>Catálogo disponível no Brasil, segundo o TMDB e JustWatch.</p>
      </div></header>
      <div className="category-genre-track platform-tabs" role="group" aria-label="Tipo de conteúdo">
        {[['todos','Todos'],['filmes','Filmes'],['series','Séries']].map(([value,label]) => <button key={value} type="button" data-tv-initial-focus={value==='todos'?'':undefined} aria-pressed={selected===value} onClick={() => {
          setParams(value==='todos' ? {} : {tipo:value});
        }}>{label}</button>)}
      </div>
      {selected !== 'series' && <PlatformGrid key={platform.slug+'movie'} platform={platform} type="movie"/>}
      {selected !== 'filmes' && <PlatformGrid key={platform.slug+'tv'} platform={platform} type="tv"/>}
    </main>
    <SiteFooter/>
  </div>;
}
