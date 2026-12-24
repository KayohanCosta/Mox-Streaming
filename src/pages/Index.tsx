import { claimHomeTitles } from "@/lib/home-catalog-order";
import PlatformCatalogRows from "@/components/PlatformCatalogRows";
import CatalogNotice from "@/components/CatalogNotice";
import { useHomeCatalog } from "@/hooks/useHomeCatalog";
import EditorialShelf from "@/components/EditorialShelf";
import CollectionTiles from "@/components/CollectionTiles";
import HeroBanner from "@/components/HeroBanner";
import ContentRow from "@/components/ContentRow";
import Top10Row from "@/components/Top10Row";
import ContinueWatchingRow from "@/components/ContinueWatchingRow";
import SiteFooter from "@/components/SiteFooter";
import Navbar from "@/components/Navbar";
import { useSavedTitles,savedAsMedia } from "@/hooks/useSavedTitles";
import { useWatchProgress } from "@/hooks/useWatchProgress";
import { isKidsProfile } from "@/lib/profiles";
import KidsHome from "./KidsHome";
import { Link } from "react-router-dom";
import { accountsEnabled } from "@/lib/account";
import { DEMO_TITLES } from "@/lib/demo-titles";

const AdultIndex = () => {
  const { highlights,nowPlaying,trending,top10,movies,series,anime,doramas,novelas,pending,failed,genreRows,retry } = useHomeCatalog();
  const saved=useSavedTitles();
  const { items: watchProgress } = useWatchProgress();
  // Personal rows keep their shortcuts; public rows claim in specified priority order.
  const seen = new Set<string>();
  const resume = watchProgress.filter(item => {
    if (item.completed || item.progress >= 100) return false;
    const key = item.type + ':' + item.id;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  const savedItems = claimHomeTitles(saved.map(savedAsMedia), seen);
  const editorial = claimHomeTitles(trending, seen, 10, item => Boolean(item.backdrop_path));
  const ranked = claimHomeTitles(top10, seen, 10);
  const cinema = claimHomeTitles(nowPlaying, seen, 12);
  // Leave some of the existing candidate pool available for genre shelves.
  const popularMovies = claimHomeTitles(movies.map(item => ({...item, media_type: 'movie'})), seen, 12);
  const popularSeries = claimHomeTitles(series.map(item => ({...item, media_type: 'tv'})), seen, 12);

  return (
    <div className="premium-home min-h-screen bg-background">
      <Navbar />
      <div className="home-top-space" aria-hidden="true" />
      <HeroBanner items={highlights} isLoading={(pending.trending || pending.nowPlaying) && !highlights.length} />
      <main className="home-catalog">
        {failed.length>0&&<CatalogNotice className="home-notice" onRetry={retry}>Algumas coleções não carregaram. Você pode continuar explorando as demais.</CatalogNotice>}
        <ContinueWatchingRow items={resume} />
        {accountsEnabled&&<section className="home-demo" aria-labelledby="home-demo-title"><h2 id="home-demo-title">Demonstrações</h2><div className="home-demo-list">{DEMO_TITLES.map(t=><Link key={t.id} to={`/demo/${t.id}`} className="home-demo-card" aria-label={`Assistir ${t.name} (${t.label})`}>
          <span className="home-demo-tag">{t.label}</span>
          <strong>{t.name}</strong>
          <span className="home-demo-meta"><b data-rating={t.rating}>{t.rating}</b>{t.year} · {t.duration} · {t.ratingName}</span>
          <span className="home-demo-summary">{t.summary}</span>
          <span className="home-demo-foot">{t.tech} · © {t.credit} · {t.license}</span>
        </Link>)}</div></section>}
        {savedItems.length>0&&<ContentRow title="Sua lista, seu momento" items={savedItems} mediaType="saved"/>}
        <EditorialShelf items={editorial} isLoading={pending.trending && !editorial.length} />
        <Top10Row items={ranked} isLoading={pending.top10 && !ranked.length} />
        <ContentRow title="Em cartaz no Brasil" items={cinema} mediaType="filme" isLoading={pending.nowPlaying && !cinema.length} />
        <CollectionTiles sources={{movies, series, anime, doramas}} />
        <ContentRow title="Filmes Populares" items={popularMovies} mediaType="filme" isLoading={pending.movies && !popularMovies.length} />
        <ContentRow title="Séries Mais Bem Avaliadas" items={popularSeries} mediaType="serie" isLoading={pending.series && !popularSeries.length} />
        <PlatformCatalogRows scope="all" excludeKeys={seen} afterRows={previous => {
          const claimed = new Set(previous);
          const genres = genreRows.flatMap(genre => {
            const candidate = new Set(claimed);
            const items = claimHomeTitles(genre.items, candidate, 12);
            if (items.length < 4) return [];
            candidate.forEach(key => claimed.add(key));
            return [{title:genre.title, items}];
          });
          const animation = claimHomeTitles(anime.map(item => ({...item,media_type:'tv'})), claimed, 12);
          const dramas = claimHomeTitles(doramas.map(item => ({...item,media_type:'tv'})), claimed, 12);
          const soaps = claimHomeTitles(novelas.map(item => ({...item,media_type:'tv'})), claimed, 12);
          return <>
            {genres.map(genre => <ContentRow key={genre.title} title={genre.title} items={genre.items} mediaType="genre" />)}
            <ContentRow title="Animes" items={animation} mediaType="anime" isLoading={pending.anime && !animation.length} />
            <ContentRow title="Doramas" items={dramas} mediaType="dorama" isLoading={pending.doramas && !dramas.length} />
            <ContentRow title="Novelas" items={soaps} mediaType="novela" isLoading={pending.novelas && !soaps.length} />
          </>;
        }} />
      </main>
      <SiteFooter />
    </div>
  );
};

const Index = () => (isKidsProfile() ? <KidsHome /> : <AdultIndex />);

export default Index;
