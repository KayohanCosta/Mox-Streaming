import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTitleSynopsis } from "@/hooks/useTitleSynopsis";
import { useTitleTrailer } from "@/hooks/useTitleTrailer";
import { useCinemaAvailability } from "@/hooks/useCinemaAvailability";
import { setPageMetadata } from "@/lib/page-metadata";
import CatalogImage from "@/components/CatalogImage";
import { EpisodeSkeletons } from "@/components/CatalogSkeleton";
import CatalogNotice from "@/components/CatalogNotice";
import { useState, useEffect, useCallback, useRef } from "react";
import { Link,useParams,useNavigate,useNavigationType } from "react-router-dom";
import { isKidsProfile } from "@/lib/profiles";
import { KIDS_GENRES, fetchDetails, fetchSeasonEpisodes, fetchSimilar, fetchCertification, MediaDetails, MediaItem, Episode, getTitle, getYear, getRating, backdropUrl, posterUrl, tmdbSrcSet } from "@/lib/tmdb";
import { licensedTitle } from "@/lib/demo-titles";
import { releasedEpisodes } from "@/lib/episode-list";
import TrailerDialog from "@/components/TrailerDialog";
import PageSkeleton from "@/components/PageSkeleton";
import SaveTitleButton from "@/components/SaveTitleButton";
import ContentRow from "@/components/ContentRow";
import SiteFooter from "@/components/SiteFooter";
import Navbar from "@/components/Navbar";
import { Baby, Star, Clock, Calendar, Play, X, Clapperboard, ArrowLeft, Ticket, Tv } from "lucide-react";
import { removeWatchProgress, useWatchProgress } from "@/hooks/useWatchProgress";
import TitleInfoDialog from "@/components/TitleInfoDialog";
import DetailSectionNav from "@/components/DetailSectionNav";
import DetailSynopsis from "@/components/DetailSynopsis";
import { groupWatchProviderSections, recentCinemaRelease } from "@/lib/watch-providers";
import EpisodeCard from "@/components/EpisodeCard";
import SeasonPicker from "@/components/SeasonPicker";

export default function DetailsPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const backButton = useRef<HTMLButtonElement>(null);
  const enteredTitle = useRef("");
  const [details, setDetails] = useState<MediaDetails | null>(null);
  const {synopsis, loading: synopsisLoading} = useTitleSynopsis(details?.id === Number(id) ? details : null, type === "movie" ? "movie" : "tv");
  useEffect(()=>{if(details?.id===Number(id))setPageMetadata(getTitle(details), `/details/${type}/${id}`, synopsis?.text || details.overview, details.backdrop_path ? backdropUrl(details.backdrop_path, "w780") : undefined);},[details,id,type,synopsis?.text]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [loading, setLoading] = useState(true);
  const [detailsError,setDetailsError]=useState(false);
  const [detailsAttempt,setDetailsAttempt]=useState(0);
  const { key: trailerKey, status: trailerStatus, retry: retryTrailer } = useTitleTrailer(id, type);
  const cinemaEligible = type === "movie" && details?.id === Number(id) && recentCinemaRelease(details.release_date, groupWatchProviderSections(details["watch/providers"]?.results?.BR).length > 0);
  const cinemaListed = useCinemaAvailability(cinemaEligible ? id : undefined, type);
  const inCinema = cinemaEligible && cinemaListed;
  const [trailerNotice,setTrailerNotice]=useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [showTitleInfo, setShowTitleInfo] = useState(false);
  const titleInfoOrigin = useRef<HTMLElement | null>(null);
  const closeTrailer=useCallback(()=>setShowTrailer(false),[]);
  useEffect(()=>{if(trailerNotice && trailerKey){setTrailerNotice(false);setShowTrailer(true);}},[trailerNotice,trailerKey]);
  const [similar, setSimilar] = useState<MediaItem[]>([]);
  const [similarLoading,setSimilarLoading]=useState(true);
  const [similarError,setSimilarError]=useState(false);
  const [similarAttempt,setSimilarAttempt]=useState(0);
  const [displayCertification, setDisplayCertification] = useState<string | null>(null);
  const [certLoaded, setCertLoaded] = useState(false);
  const { items: progressItems } = useWatchProgress();
  const [episodeListLoading,setEpisodeListLoading]=useState(false);
  const [episodeListError,setEpisodeListError]=useState(false);
  const seasonRequests=useRef(new Map<string,Promise<Episode[]>>());
  const seasonListRequest=useRef(0);
  const loadSeason=useCallback((season:number)=>{
    const key=`${id}:${season}`;const old=seasonRequests.current.get(key);if(old)return old;
    const promise=fetchSeasonEpisodes(Number(id),season).then(list=>releasedEpisodes(list)).catch(error=>{seasonRequests.current.delete(key);throw error;});
    if(seasonRequests.current.size>=64)seasonRequests.current.delete(seasonRequests.current.keys().next().value!);
    seasonRequests.current.set(key,promise);return promise;
  },[id]);
  const loadSeasonIntoList=useCallback(async(season:number)=>{
    const request=++seasonListRequest.current;setEpisodeListLoading(true);setEpisodeListError(false);
    try{const list=await loadSeason(season);if(request===seasonListRequest.current)setEpisodes(list);}
    catch{if(request===seasonListRequest.current){setEpisodes([]);setEpisodeListError(true);}}
    finally{if(request===seasonListRequest.current)setEpisodeListLoading(false);}
  },[loadSeason]);
  const savedProgress = progressItems.find(x => x.id === Number(id) && x.type === type);
  useEffect(() => {
    if (!id || !type) return;
    let active=true;setLoading(true);setDetailsError(false);
    setSelectedSeason(1);
    setEpisodes([]);
    fetchDetails(Number(id), type as "movie" | "tv")
      .then((data) => {
        if(!active)return;setDetails(data);
        if (type === "tv" && data.seasons?.length) {
          const firstReal = data.seasons.find((s) => s.season_number > 0);
          if (firstReal) {
            setSelectedSeason(firstReal.season_number);
            void loadSeasonIntoList(firstReal.season_number);
          }
        }
      })
      .catch(()=>{if(active){setDetails(null);setDetailsError(true);}})
      .finally(() => {if(active)setLoading(false);});

    setShowTrailer(false);
    setShowTitleInfo(false); titleInfoOrigin.current = null;
    setTrailerNotice(false);

    setDisplayCertification(null);setCertLoaded(false);
    fetchCertification(Number(id), type as "movie" | "tv")
      .then((c) => {if(active){setDisplayCertification(c);setCertLoaded(true);}})
      .catch(() => {if(active){setDisplayCertification(null);setCertLoaded(true);}});
    return()=>{active=false;};
  }, [id, type,loadSeasonIntoList,detailsAttempt]);

  useEffect(()=>{
    if(!id||!type)return;
    let active=true;setSimilarLoading(true);setSimilarError(false);setSimilar([]);
    fetchSimilar(Number(id),type as "movie"|"tv").then(data=>{if(active)setSimilar(data);})
      .catch(()=>{if(active)setSimilarError(true);}).finally(()=>{if(active)setSimilarLoading(false);});
    return()=>{active=false;};
  },[id,type,similarAttempt]);

  const handleSeasonChange = (seasonNum: number) => {
    setSelectedSeason(seasonNum);
    if (id) {
      void loadSeasonIntoList(seasonNum);
    }
  };

  useEffect(() => {
    const entry = `${type}:${id}`;
    if (loading || details?.id !== Number(id) || enteredTitle.current === entry) return;
    enteredTitle.current = entry;
    if (navigationType !== "POP" && document.documentElement.dataset.input === "remote") backButton.current?.focus({preventScroll:true});
  }, [loading, details, id, type, navigationType]);
  if (loading) return <PageSkeleton/>;
  if (isKidsProfile() && details && !certLoaded) return <PageSkeleton/>;
  if (isKidsProfile() && details && !(details.genres?.some(g => KIDS_GENRES.includes(g.id)) && (displayCertification === "L" || displayCertification === "10")))
    return <div className="min-h-screen bg-background"><Navbar/><main className="browse-page"><div className="library-empty" role="alert"><Baby size={35}/><h1>Este título não está no perfil Kids</h1><p>No perfil Kids só aparecem títulos de animação e família com classificação livre ou 10 anos.</p><Link className="action-primary" to="/">Voltar ao início</Link></div></main></div>;
  if (!details) return <div className="min-h-screen bg-background"><Navbar/><main className="browse-page"><div className="library-empty" role={detailsError?"alert":undefined}><X size={35}/><h1>{detailsError?"Não conseguimos abrir este título agora.":"Esta história não foi encontrada."}</h1><p>{detailsError?"Confira sua conexão e tente novamente. Seu progresso continua salvo.":"Explore o catálogo para encontrar sua próxima história."}</p>{detailsError&&<button className="action-primary" onClick={()=>setDetailsAttempt(n=>n+1)}>Tentar novamente</button>}<Link to="/" className="action-secondary">Voltar ao início</Link></div></main></div>;

  const title = getTitle(details);
  const year = getYear(details);
  const rating = getRating(details);
  const runtime = details.runtime || (details.episode_run_time?.[0] ?? 0);
  const tvMode = document.documentElement.classList.contains("tv-mode");

  const trailerSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${title} ${year} trailer oficial dublado legendado português`)}`;

  const filteredSeasons = details.seasons?.filter((s) => s.season_number > 0) || [];
  const licensed = type === "movie" ? licensedTitle(details.external_ids?.imdb_id || details.imdb_id) : undefined;
  const showPlatforms = (event: {currentTarget: HTMLButtonElement}) => {
    titleInfoOrigin.current = event.currentTarget;
    setShowTitleInfo(true);
  };
  return (
    <div className="title-detail-page min-h-screen bg-background text-foreground overflow-x-hidden">
      <div className="fixed top-0 left-0 right-0 z-50">
        <Navbar />
      </div>

      {/* Hero */}
      <div className="details-hero premium-detail-hero relative w-full min-h-[70vh]">
        <CatalogImage src={backdropUrl(details.backdrop_path, "w1280")} srcSet={tmdbSrcSet(backdropUrl(details.backdrop_path, "w1280"), [780,1280])} sizes="(max-width: 700px) 100vw, 94vw" alt="" priority loading="eager" width={1280} height={720} className="detail-hero-backdrop absolute inset-0 w-full h-full" />
        <div className="detail-hero-scrim absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" aria-hidden="true" />

        <button type="button" ref={backButton} className="detail-back" onClick={() => window.history.state?.idx > 0 ? navigate(-1) : navigate("/") }><ArrowLeft size={18} /> Voltar ao catálogo</button>
        <div className="relative z-10 flex items-end min-h-[70vh] pb-12">
          <div className="details-poster"><CatalogImage src={posterUrl(details.poster_path, tvMode ? "w342" : "w500")} srcSet={tmdbSrcSet(posterUrl(details.poster_path), [185,342,500])} sizes="(max-width: 700px) 40vw, 230px" alt={title} loading="eager" width={500} height={750}/></div>
          <div className="details-copy px-4 md:px-12 max-w-3xl">
            <span className="eyebrow detail-eyebrow">{type === "movie" ? "Filme" : "Série"}{year && ` · ${year}`}</span>
            <h1 className="details-title mb-4">{title}</h1>
            {inCinema && <span className="detail-cinema-badge"><Ticket size={17} aria-hidden="true" /> Em cartaz nos cinemas</span>}

            <div className="flex items-center gap-4 mb-4 text-sm">
              <span className="flex items-center gap-1 text-yellow-400">
                <Star className="w-4 h-4 fill-current" /> {rating}%
              </span>
              {year && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Calendar className="w-4 h-4" /> {year}
                </span>
              )}
              {runtime > 0 && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Clock className="w-4 h-4" /> {runtime} min
                </span>
              )}
            </div>

            {details.genres?.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {details.genres.map((g) => (
                  <span key={g.id} className="px-3 py-1 bg-secondary rounded-full text-xs font-medium">
                    {g.name}
                  </span>
                ))}
              </div>
            )}

            {synopsis ? <DetailSynopsis key={`${type}-${details.id}`} text={synopsis.text} language={synopsis.language}/> :
              <p className="detail-synopsis-empty" role="status">{synopsisLoading ? "Buscando sinopse…" : "A sinopse ainda não está disponível na fonte de metadados."}</p>}

            <div className="detail-actions">
              {licensed ? <Link to={`/demo/${licensed.id}`} className="detail-action detail-action-primary">
                <Play className="w-5 h-5 fill-current" aria-hidden="true" /> Assistir
              </Link> : <button type="button" className="detail-action detail-action-primary" onClick={showPlatforms}>
                <Tv className="w-5 h-5" aria-hidden="true" /> Onde assistir
              </button>}
              {/* The trailer remains actionable even when there is no licensed video. */}
              {trailerStatus === "missing" ? <a className="detail-action" href={trailerSearchUrl} target="_blank" rel="noopener noreferrer" title="Buscar trailer oficial em português no YouTube"><Clapperboard size={19} aria-hidden="true" /> Trailer</a> : <button
                onClick={() => { if (trailerKey) setShowTrailer(true); else { setTrailerNotice(true); if (trailerStatus === "error") retryTrailer(); } }}
                aria-busy={trailerStatus === "loading"}
                aria-describedby={trailerNotice && !trailerKey ? "trailer-availability" : undefined}
                type="button"
                className="detail-action"
              >
                <Clapperboard size={19} aria-hidden="true" /> Trailer
              </button>}
              <SaveTitleButton item={details} type={type==="movie"?"movie":"tv"}/>
              <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger className="detail-options-trigger flex items-center justify-center w-10 h-10 rounded-full hover:bg-[#28283a] transition-colors border border-[#28283a] shadow-md" aria-label="Mais op&#231;&#245;es" style={{ marginLeft: 8 }}>
                  <svg width="22" height="22" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="4" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="10" cy="16" r="1.5"/></svg>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content className="detail-options-menu" data-detail-options-dropdown align="end" sideOffset={8} collisionPadding={12}>
                    {!savedProgress && <DropdownMenu.Label className="detail-options-status">Sem hist&#243;rico neste perfil</DropdownMenu.Label>}
                    <DropdownMenu.Item disabled={!savedProgress} onSelect={() => removeWatchProgress(details.id,type==="movie"?"movie":"tv")}>Reiniciar</DropdownMenu.Item>
                    <DropdownMenu.Item disabled={!savedProgress} className="detail-options-destructive" onSelect={() => removeWatchProgress(details.id,type==="movie"?"movie":"tv")}>Remover dos Assistidos</DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
              {trailerNotice && !trailerKey && trailerStatus !== "missing" && <p id="trailer-availability" className="trailer-availability" role="status">{trailerStatus === "loading" ? "Buscando trailer…" : <>Não foi possível carregar o trailer. <a href={trailerSearchUrl} target="_blank" rel="noopener noreferrer">Buscar no YouTube</a></>}</p>}
            </div>
          </div>
        </div>
      </div>

      {showTrailer && trailerKey && (
        <TrailerDialog title={title} videoKey={trailerKey} onClose={closeTrailer} year={year}
          backdrop={details.backdrop_path ? backdropUrl(details.backdrop_path, "w1280") : null} />
      )}

      <DetailSectionNav key={`${type}-${id}`} sections={[
          ...(type === "tv" && filteredSeasons.length ? [{id:"episodes", label:"Episódios"}] : []),
          {id:"facts", label:"Detalhes", action:<TitleInfoDialog details={details} certification={displayCertification} synopsis={synopsis} inCinema={inCinema} open={showTitleInfo} onOpenChange={setShowTitleInfo} onCloseAutoFocus={event => { const origin=titleInfoOrigin.current; titleInfoOrigin.current=null; if(origin?.isConnected){event.preventDefault();origin.focus({preventScroll:true});} }} />},
          ...(similarLoading || similarError || similar.some(item => item.poster_path) ? [{id:"similar", label:"Relacionados"}] : []),
        ]} />

      <main className="detail-content">
        {type === "tv" && filteredSeasons.length > 0 && (
          <section id="detail-episodes" className="detail-episodes" aria-labelledby="episodes-heading">
            <header className="detail-section-heading">
              <div><h2 id="episodes-heading" tabIndex={-1} data-section-heading>Episódios</h2>
                <p>{filteredSeasons.length} {filteredSeasons.length === 1 ? "temporada" : "temporadas"}{!episodeListLoading && episodes.length > 0 && ` · ${episodes.length} episódios nesta temporada`}</p>
              </div>
              <SeasonPicker seasons={filteredSeasons} selected={selectedSeason} onChange={handleSeasonChange} />
            </header>
            <div className="detail-episode-grid" aria-busy={episodeListLoading}>
              {episodeListLoading ? <><span className="sr-only" role="status">Carregando episódios.</span><EpisodeSkeletons/></> : episodeListError ? <CatalogNotice className="detail-episode-notice" onRetry={()=>void loadSeasonIntoList(selectedSeason)}>Não foi possível carregar os episódios desta temporada.</CatalogNotice> : episodes.length ? episodes.map(ep => <EpisodeCard key={ep.id} episode={ep} />) : <p className="detail-section-note">Nenhum episódio encontrado para esta temporada.</p>}
            </div>
          </section>
        )}


        {(similarLoading || similarError || similar.some(item => item.poster_path)) && (
          <section id="detail-similar" className="detail-related" aria-label="Conteúdos relacionados" tabIndex={-1}>
            {similarError ? <><h2 className="detail-related-error-heading" tabIndex={-1} data-section-heading>Conteúdos relacionados</h2><CatalogNotice className="detail-related-notice" onRetry={()=>setSimilarAttempt(n=>n+1)}>Não foi possível carregar conteúdos relacionados.</CatalogNotice></> : <ContentRow title="Conteúdos relacionados" items={similar} isLoading={similarLoading} mediaType={type === "movie" ? "filme" : "serie"} />}
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
