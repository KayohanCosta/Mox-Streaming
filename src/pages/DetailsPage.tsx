import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTitleSynopsis } from "@/hooks/useTitleSynopsis";
import { useTitleTrailer } from "@/hooks/useTitleTrailer";
import { useCinemaAvailability } from "@/hooks/useCinemaAvailability";
import { setPageMetadata } from "@/lib/page-metadata";
import CatalogImage from "@/components/CatalogImage";
import { EpisodeSkeletons } from "@/components/CatalogSkeleton";
import CatalogNotice from "@/components/CatalogNotice";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Link,useParams,useSearchParams,useNavigate,useNavigationType } from "react-router-dom";
import { isKidsProfile } from "@/lib/profiles";
import { KIDS_GENRES, fetchDetails, fetchSeasonEpisodes, fetchSimilar, fetchCertification, MediaDetails, MediaItem, Episode, getTitle, getYear, getRating, backdropUrl, posterUrl, tmdbSrcSet } from "@/lib/tmdb";
import { diretoflixEnabled, diretoflixLookup, diretoflixSources, addonAudioOptions, selectAddonStream, type AddonSource, type AddonBlockedSource } from "@/lib/diretoflix";
import { subtitleMediaId } from "@/lib/subtitles";
import { completeEpisodeList } from "@/lib/episode-list";
import TrailerDialog from "@/components/TrailerDialog";
import RedeMuviDialog from "@/components/RedeMuviDialog";
import PageSkeleton from "@/components/PageSkeleton";
import SaveTitleButton from "@/components/SaveTitleButton";
import ContentRow from "@/components/ContentRow";
import SiteFooter from "@/components/SiteFooter";
import Navbar from "@/components/Navbar";
import { Baby, Star, Clock, Calendar, Play, X, Clapperboard, ArrowDown, ArrowLeft, Loader2, Ticket, Info } from "lucide-react";
import IPTVPlayer, { type ResolvedStream } from "@/components/IPTVPlayer";
import { saveWatchProgress, getWatchProgress, removeWatchProgress, useWatchProgress } from "@/hooks/useWatchProgress";
import { CONTENT_UNAVAILABLE_MESSAGE, fetchMovieSources, resolveMovieStream, fetchSeriesSources, resolveEpisodeStream, prepareEpisodeStream, prepareMovieStream, type SeriesSources, type MovieLanguage, type MovieLanguageOption } from "@/lib/redecanais";
import { isRedeMuviDetailPreview, redeMuviMovieAPI } from "@/lib/redemuvi";
import { redeMuviXtreamActive, fetchRedeMuviXtreamMovie, resolveRedeMuviXtreamMovieCandidates, fetchRedeMuviXtreamTvMetadata, resolveRedeMuviXtreamEpisodeCandidates } from "@/lib/redemuvi-xtream";
import TitleInfoDialog from "@/components/TitleInfoDialog";
import DetailSectionNav from "@/components/DetailSectionNav";
import DetailSynopsis from "@/components/DetailSynopsis";
import { groupWatchProviderSections, recentCinemaRelease } from "@/lib/watch-providers";
import AvailableEpisodeCard from "@/components/AvailableEpisodeCard";
import SeasonPicker from "@/components/SeasonPicker";

type PlayerSource = "iptv-1" | "iptv-2" | "iptv-3";
type PlayerTab = "iptv-1" | "iptv-2" | "iptv-3";

interface PlayerState {
  open: boolean;
  tab: PlayerTab;
  source: PlayerSource;
  seasonNum?: number;
  episodeNum?: number;
  initialTime?: number;
  language?: MovieLanguage;
}

const localAddonTest = !diretoflixEnabled && import.meta.env.DEV && import.meta.env.VITE_ADDON_LOCAL_TEST === "1";

export default function DetailsPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const embedPreview = !diretoflixEnabled && isRedeMuviDetailPreview(type, Number(id));
  const useRedeMuviXtream = !diretoflixEnabled && redeMuviXtreamActive && !embedPreview && !localAddonTest;
  const redeMovie = !diretoflixEnabled && type === "movie" && Boolean(redeMuviMovieAPI) && !useRedeMuviXtream && !embedPreview;
  const [localAddonMovie,setLocalAddonMovie] = useState(false);
  const [localAddonTV,setLocalAddonTV] = useState(false);
  const [localProbeResolvedKey,setLocalProbeResolvedKey] = useState<string|null>(null);
  const [seriesLookupResolvedKey,setSeriesLookupResolvedKey] = useState<string|null>(null);
  const [movieLookupResolvedKey,setMovieLookupResolvedKey] = useState<string|null>(null);
  const [searchParams]=useSearchParams();
  const resumeRequest=useRef("");
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const backButton = useRef<HTMLButtonElement>(null);
  const playerOrigin = useRef<HTMLElement | null>(null);
  const enteredTitle = useRef("");
  const [details, setDetails] = useState<MediaDetails | null>(null);
  const redeMuviXtreamLookup = useMemo(() => details?.id === Number(id) ? {
    title: getTitle(details),
    originalTitle: details.original_title || details.original_name,
    year: getYear(details),
  } : undefined, [details, id]);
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
  const [certification, setCertification] = useState("L");
  const [displayCertification, setDisplayCertification] = useState<string | null>(null);
  const [certLoaded, setCertLoaded] = useState(false);
  const [player, setPlayer] = useState<PlayerState>({ open: false, tab: "iptv-1", source: "iptv-1" });
  const { items: progressItems } = useWatchProgress();
  const [seriesSources, setSeriesSources] = useState<SeriesSources | null>(null);
  const [seriesLookupError,setSeriesLookupError] = useState<string|null>(null);
  const [sourceRetry,setSourceRetry] = useState(0);
  const [episodeListLoading,setEpisodeListLoading]=useState(false);
  const [episodeListError,setEpisodeListError]=useState(false);
  const seasonRequests=useRef(new Map<string,Promise<Episode[]>>());
  const seasonListRequest=useRef(0);
  const warmRequests=useRef(new Map<string,{promise:Promise<boolean>;expires:number}>());
  const [nextState,setNextState]=useState<{from:string;season:number;episode:number;name:string;list:Episode[]}|null>(null);
  const [nextPreparing,setNextPreparing]=useState(false);
  const [startedKey,setStartedKey]=useState("");
  const playerKey=`${type}-${id}-${player.seasonNum||0}-${player.episodeNum||0}`;
  const nextEpisode=nextState?.from===playerKey?nextState:undefined;
  const seasonMetadataRef=useRef({sources:seriesSources?.episodes,seasonCount:0});
  seasonMetadataRef.current={sources:seriesSources?.episodes,seasonCount:(details?.seasons||[]).filter(s=>s.season_number>0).length};
  const loadSeason=useCallback((season:number)=>{
    const supplement=(list:Episode[])=>completeEpisodeList(list,seasonMetadataRef.current.sources,season,seasonMetadataRef.current.seasonCount);
    const key=`${id}:${season}`;const old=seasonRequests.current.get(key);if(old)return old.then(supplement);
    const promise=fetchSeasonEpisodes(Number(id),season).catch(error=>{seasonRequests.current.delete(key);throw error;});
    if(seasonRequests.current.size>=64)seasonRequests.current.delete(seasonRequests.current.keys().next().value!);
    seasonRequests.current.set(key,promise);return promise.then(supplement);
  },[id]);
  const loadSeasonIntoList=useCallback(async(season:number)=>{
    const request=++seasonListRequest.current;setEpisodeListLoading(true);setEpisodeListError(false);
    try{const list=await loadSeason(season);if(request===seasonListRequest.current)setEpisodes(list);}
    catch{if(request===seasonListRequest.current){setEpisodes([]);setEpisodeListError(true);}}
    finally{if(request===seasonListRequest.current)setEpisodeListLoading(false);}
  },[loadSeason]);
  useEffect(()=>{if(seriesSources&&type==="tv")void loadSeasonIntoList(selectedSeason);},[seriesSources,type,selectedSeason,loadSeasonIntoList]);
  const transitionRef = useRef(0);
  const playbackLanguageRef = useRef<MovieLanguage>("pt");
  const savedProgress = progressItems.find(x => x.id === Number(id) && x.type === type);
  const [addonEpisode,setAddonEpisode] = useState<{key:string;items:AddonSource[];restricted?:number;blocked?:AddonBlockedSource[]}|null>(null);
  const [restrictedMovieSources,setRestrictedMovieSources]=useState(0);
  const [blockedMovieSources,setBlockedMovieSources]=useState<AddonBlockedSource[]>([]);
  const addonId = details?.id === Number(id) ? (details.external_ids?.imdb_id || details.imdb_id || "tmdb:"+id) : undefined;
  const addonEpisodeKey = addonId+":"+player.seasonNum+":"+player.episodeNum;
  useEffect(()=>{
    if(!diretoflixEnabled||type!=="tv"||!player.open||!addonId||!player.seasonNum||!player.episodeNum)return;
    setAddonEpisode(null);
    const c=new AbortController();
    diretoflixLookup("series",addonEpisodeKey,details?.original_language,c.signal).then(({items,restricted,blocked})=>{if(!c.signal.aborted){setAddonEpisode({key:addonEpisodeKey,items,restricted,blocked});setPlayer(p=>{const lang=p.language||"pt";return {...p,language:items.some(v=>v.language===lang)?lang:items[0]?.language||lang};});}}).catch(()=>{if(!c.signal.aborted)setAddonEpisode({key:addonEpisodeKey,items:[]});});
    return()=>c.abort();
  },[addonEpisodeKey,addonId,details?.original_language,player.open,player.seasonNum,player.episodeNum,type,sourceRetry]);
  const [audioOptions, setAudioOptions] = useState<MovieLanguageOption[] | undefined>();

  useEffect(() => {
    setLocalAddonMovie(false);
    if (embedPreview || redeMovie || !localAddonTest || type !== "movie" || !id) return;
    const controller = new AbortController();
    void fetch(`/addon-local/catalog/movie/${id}`, {signal:controller.signal})
      .then(response=>response.ok?response.json():null)
      .then(data=>{
        if(controller.signal.aborted||!data?.available)return;
        setLocalAddonMovie(true);
        void fetch(`/addon-local/resolve/movie/${id}`, {signal:controller.signal}).catch(()=>{});
      }).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setLocalProbeResolvedKey(`${type}:${id}`);});
    return () => controller.abort();
  }, [id,type,redeMovie,embedPreview]);

  useEffect(() => {
    setLocalAddonTV(false);
    if (embedPreview || !localAddonTest || type !== "tv" || !id || !details || details.id !== Number(id)) return;
    const controller = new AbortController();
    const params=new URLSearchParams({title:getTitle(details),original_title:details.original_name||"",year:getYear(details)});
    void fetch(`/addon-local/catalog/tv/${id}?${params}`, {signal:controller.signal})
      .then(response=>response.ok?response.json():null)
      .then(data=>{if(!controller.signal.aborted&&data?.available)setLocalAddonTV(true);})
      .catch(()=>{})
      .finally(()=>{if(!controller.signal.aborted)setLocalProbeResolvedKey(`${type}:${id}`);});
    return () => controller.abort();
  }, [id,type,details,sourceRetry,embedPreview]);

  useEffect(() => {
    setAudioOptions(undefined);
    setRestrictedMovieSources(0);
    setBlockedMovieSources([]);
    setMovieLookupResolvedKey(null);
    if (type !== "movie" || !id || embedPreview || !redeMuviXtreamLookup) return;
    if (localAddonMovie) {
      setAudioOptions([{id:"pt",available:true,label:"Português (Dublado)",version:"dublado",audio_language:"pt"}]);
      setMovieLookupResolvedKey(id);
      return;
    }
    const controller = new AbortController();
    if (diretoflixEnabled) {
      if (!addonId) return;
      diretoflixLookup("movie",addonId,details?.original_language,controller.signal).then(({items,restricted,blocked})=>{if(!controller.signal.aborted){setAudioOptions(addonAudioOptions(items));setRestrictedMovieSources(restricted);setBlockedMovieSources(blocked);}}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setMovieLookupResolvedKey(id);});
      return()=>controller.abort();
    }
    if (useRedeMuviXtream) {
      fetchRedeMuviXtreamMovie(Number(id), undefined, controller.signal, redeMuviXtreamLookup)
        .then((res) => {
          if (controller.signal.aborted) return;
          const hasAny = res.streams.length > 0;
          const langs = new Set(res.streams.map((s) => (s.language || "").toLowerCase()));
          const hasPt = hasAny && (langs.size === 0 || langs.has("") || [...langs].some((l) => l.startsWith("pt")));
          const hasEn = hasAny && (langs.size === 0 || langs.has("") || [...langs].some((l) => l.startsWith("en")));
          setAudioOptions([
            { id: "pt", available: hasPt || hasAny, label: "Português (Dublado)", version: "dublado", audio_language: "pt" },
            { id: "en", available: hasEn || hasAny, label: "Original (Legendado)", version: "legendado", audio_language: "en" },
          ]);
        })
        .catch(() => { /* No confirmed source: show the platform lookup instead. */ })
        .finally(() => { if (!controller.signal.aborted) setMovieLookupResolvedKey(id); });
      return () => controller.abort();
    }
    fetchMovieSources(Number(id), controller.signal)
      .then((data) => { if (!controller.signal.aborted) setAudioOptions(data.languages); })
      .catch(() => { /* No confirmed source: show the platform lookup instead. */ })
      .finally(() => { if (!controller.signal.aborted) setMovieLookupResolvedKey(id); });
    return () => controller.abort();
  }, [id, type, details, redeMuviXtreamLookup, localAddonMovie, sourceRetry, embedPreview, useRedeMuviXtream, addonId]);

  useEffect(() => {
    if (!id || !type) return;
    let active=true;setLoading(true);setDetailsError(false);
    setPlayer({ open: false, tab: "iptv-1", source: "iptv-1" });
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
      .then((c) => {if(active){setCertification(c || "L");setDisplayCertification(c);setCertLoaded(true);}})
      .catch(() => {if(active){setCertification("L");setDisplayCertification(null);setCertLoaded(true);}});
    return()=>{active=false;};
  }, [id, type,loadSeasonIntoList,detailsAttempt]);

  useEffect(()=>{
    if(!id||!type)return;
    let active=true;setSimilarLoading(true);setSimilarError(false);setSimilar([]);
    fetchSimilar(Number(id),type as "movie"|"tv").then(data=>{if(active)setSimilar(data);})
      .catch(()=>{if(active)setSimilarError(true);}).finally(()=>{if(active)setSimilarLoading(false);});
    return()=>{active=false;};
  },[id,type,similarAttempt]);

  useEffect(() => {
    setSeriesSources(null);
    setSeriesLookupError(null);
    if (type !== "tv" || !details || details.id !== Number(id) || embedPreview) return;
    if (diretoflixEnabled) return;
    if (localAddonTest && localProbeResolvedKey !== `${type}:${id}`) return;
    if (localAddonTest && !localAddonTV) return;
    const controller = new AbortController();
    const lookupKey=`${id}:${localAddonTV ? "addon" : "legacy"}`;
    if (localAddonTV) {
      void fetch(`/addon-local/episodes/tv/${id}`, {signal:controller.signal})
        .then(response=>{if(!response.ok)throw new Error("Episódios indisponíveis.");return response.json();})
        .then(data=>{if(!controller.signal.aborted)setSeriesSources(data as SeriesSources);})
        .catch(()=>{if(!controller.signal.aborted)setSeriesLookupError(CONTENT_UNAVAILABLE_MESSAGE);})
        .finally(()=>{if(!controller.signal.aborted)setSeriesLookupResolvedKey(lookupKey);});
      return ()=>controller.abort();
    }
    if (useRedeMuviXtream) {
      fetchRedeMuviXtreamTvMetadata(Number(id), controller.signal, redeMuviXtreamLookup)
        .then((res) => {
          if (controller.signal.aborted) return;
          const mapped: SeriesSources["episodes"] = [];
          const meta = res.data;
          if (meta?.seasons && Array.isArray(meta.seasons)) {
            for (const s of meta.seasons) {
              const sNum = Number(s.season_number ?? s.season ?? 0);
              if (!sNum || !Array.isArray(s.episodes)) continue;
              for (const ep of s.episodes) {
                const eNum = Number(ep.episode_number ?? ep.episode ?? 0);
                if (!eNum) continue;
                const epLang = (ep.lang ?? "").toLowerCase();
                const langs: MovieLanguage[] = epLang.startsWith("en") ? ["en"] : ["pt"];
                for (const language of langs) {
                  mapped.push({ season: sNum, episode: eNum, language, page_url: "" });
                }
              }
            }
          } else if (meta?.episodes && Array.isArray(meta.episodes)) {
            for (const ep of meta.episodes) {
              const sNum = ep.season ?? ep.season_number ?? null;
              const eNum = Number(ep.episode ?? ep.episode_number ?? 0);
              if (!eNum) continue;
              const epLang = (ep.language ?? ep.lang ?? "").toLowerCase();
              mapped.push({ season: sNum === null ? null : Number(sNum), episode: eNum, language: epLang.startsWith("en") ? "en" : "pt", page_url: "" });
            }
          }
          setSeriesSources({ tmdb_id: Number(id), title: getTitle(details), episodes: mapped, numbering: "season" });
        })
        .catch(() => { /* Direct episode resolution still works on click. */ })
        .finally(() => { if (!controller.signal.aborted) setSeriesLookupResolvedKey(lookupKey); });
      return () => controller.abort();
    }
    fetchSeriesSources(Number(id), {title:getTitle(details),original_title:details.original_name,year:getYear(details)}, controller.signal)
      .then(data=>{if (!controller.signal.aborted) setSeriesSources(data);})
      .catch(()=>{ /* A lista pode falhar enquanto a resolução direta ainda funciona. */ })
      .finally(()=>{if(!controller.signal.aborted)setSeriesLookupResolvedKey(lookupKey);});
    return ()=>controller.abort();
  }, [id,type,details,redeMuviXtreamLookup,localAddonTV,localProbeResolvedKey,sourceRetry,embedPreview,useRedeMuviXtream]);
  useEffect(() => {
    if (localAddonTest && type === "tv" && localProbeResolvedKey === `${type}:${id}` && !localAddonTV) {
      setPlayer(current => current.open ? {...current, open:false} : current);
    }
  }, [id,type,localProbeResolvedKey,localAddonTV]);
  useEffect(()=>()=>{transitionRef.current+=1;},[id,type]);

  useEffect(() => {
    if (player.open) {
      document.body.classList.add("overflow-hidden");
    } else {
      document.body.classList.remove("overflow-hidden");
    }
    return () => document.body.classList.remove("overflow-hidden");
  }, [player.open]);

  const handleSeasonChange = (seasonNum: number) => {
    setSelectedSeason(seasonNum);
    if (id) {
      void loadSeasonIntoList(seasonNum);
    }
  };

  const absoluteEpisode = useCallback((seasonNum: number, episodeNum: number) => {
    const seasons=(details?.seasons || []).filter(s=>s.season_number>0&&s.season_number<seasonNum);
    // Refuse an offset if TMDB omitted a preceding season.
    if (seasons.length !== seasonNum-1) return undefined;
    const current=details?.seasons?.find(s=>s.season_number===seasonNum);
    // Some TMDB series number episodes continuously across seasons.
    if (seasonNum>1 && current && episodeNum>current.episode_count) return episodeNum;
    return seasons.reduce((total,s)=>total+s.episode_count,0)+episodeNum;
  },[details]);
  const sourceIndex = useMemo(() => {
    const keys = new Set<string>();
    for (const source of seriesSources?.episodes ?? []) {
      if (source.language === "pt" || source.language === "en") keys.add(`${source.season}:${source.episode}`);
    }
    return keys;
  }, [seriesSources]);
  const episodeHasSource = useCallback((season: number, episode: number) => {
    if (embedPreview || (diretoflixEnabled && !!addonId)) return true;
    if (seriesSources?.tmdb_id !== Number(id)) return false;
    if (useRedeMuviXtream && seriesSources.episodes.length === 0) return true;
    return sourceIndex.has(`${season}:${episode}`) || sourceIndex.has(`null:${absoluteEpisode(season, episode)}`);
  }, [embedPreview, useRedeMuviXtream, seriesSources, id, absoluteEpisode, sourceIndex,addonId]);
  const movieHasSource = embedPreview || (useRedeMuviXtream && movieLookupResolvedKey !== id) || (movieLookupResolvedKey === id && !!audioOptions?.some(option => option.available && (option.id === "pt" || option.id === "en")));
  const tvPending = (diretoflixEnabled && type==="tv" && !!addonId) || useRedeMuviXtream && type === "tv" && seriesLookupResolvedKey !== `${id}:${localAddonTV ? "addon" : "legacy"}`;
  const canOpenPlayer = type === "movie" ? movieHasSource : embedPreview || tvPending || (seriesSources?.tmdb_id === Number(id) && (useRedeMuviXtream || seriesSources.episodes.some(source => source.language === "pt" || source.language === "en")));
  const openPlayer = useCallback((seasonNum?: number, episodeNum?: number, resume = true, allowUnlisted = false) => {
    if (!details || (!canOpenPlayer && !allowUnlisted)) return;
    transitionRef.current+=1;
    setStartedKey("");
    if(diretoflixEnabled)setAddonEpisode(null);
    const mediaType=type === "movie" ? "movie" : "tv";
    const previous=resume ? getWatchProgress(Number(id),mediaType,seasonNum,episodeNum) : undefined;
    const index=absoluteEpisode(seasonNum || 1,episodeNum || 1);
    const available = mediaType === "movie"
      ? audioOptions?.filter(option => option.available).map(option => ({ language: option.id }))
      : seriesSources?.episodes.filter(e=>(e.season===seasonNum&&e.episode===episodeNum)||(e.season===null&&e.episode===index));
    const defaultLanguage=available?.length&&!available.some(e=>e.language==="pt") ? "en" : "pt";
    const requestedLanguage=previous?.language || (resume ? defaultLanguage : playbackLanguageRef.current);
    const language=available?.length && !available.some(e=>e.language===requestedLanguage) ? defaultLanguage : requestedLanguage;
    playbackLanguageRef.current=language;
    setPlayer({open:true,tab:"iptv-1",source:"iptv-1",seasonNum,episodeNum,initialTime:previous?.completed?0:previous?.currentTime || 0,language});
  },[details,id,type,seriesSources,absoluteEpisode,canOpenPlayer,audioOptions]);
  useEffect(()=>{
    if(!searchParams.has("resume")||!details||details.id!==Number(id))return;
    const key=`${type}:${id}`;if(resumeRequest.current===key)return;
    const previous=getWatchProgress(Number(id),type==="movie"?"movie":"tv");
    if(previous&&!previous.completed&&canOpenPlayer&&(type==="movie"||episodeHasSource(previous.season||1,previous.episode||1))){resumeRequest.current=key;openPlayer(previous.season,previous.episode);}
  },[searchParams,details,id,type,openPlayer,embedPreview,canOpenPlayer,episodeHasSource]);
  const closePlayer = useCallback(() => {
    transitionRef.current+=1;
    setPlayer(p=>({...p,open:false}));
    const origin=playerOrigin.current;
    playerOrigin.current=null;
    if(origin)requestAnimationFrame(()=>{if(origin.isConnected)origin.focus({preventScroll:true});else backButton.current?.focus({preventScroll:true});});
  },[]);
  useEffect(() => {
    if (!player.open || !redeMovie || embedPreview) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) closePlayer();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [player.open, redeMovie, closePlayer, embedPreview]);
  const retrySource=useCallback(async()=>{
    if(diretoflixEnabled&&addonId){
      const kind=type==="tv"?"series":"movie";
      const key=kind==="series"?addonEpisodeKey:addonId;
      try{await diretoflixLookup(kind,key,details?.original_language,undefined,true);}catch{/* Retry still exposes the provider error. */}
    }
    setSourceRetry(value=>value+1);
  },[addonId,addonEpisodeKey,type,details?.original_language]);
  const getPlayerUrl = useCallback(
    async (_source: string, seasonNum?: number, episodeNum?: number, language: MovieLanguage = "pt", signal?: AbortSignal): Promise<ResolvedStream> => {
      if(diretoflixEnabled){if(!addonId)throw Error("Título sem identificação.");const media=type==="tv"?"series":"movie";const key=media==="series"?addonId+":"+seasonNum+":"+episodeNum:addonId;return selectAddonStream(await diretoflixSources(media,key,details?.original_language,signal),language); }
      if (useRedeMuviXtream) {
        if (type === "movie") {
          const candidates = await resolveRedeMuviXtreamMovieCandidates(Number(id), language, signal, redeMuviXtreamLookup);
          const [primary, ...rest] = candidates;
          return { url: primary.url, format: primary.format, variants: primary.variants, name: primary.name, fallbacks: rest };
        }
        const targetSeason = seasonNum ?? selectedSeason ?? 1;
        const targetEpisode = episodeNum ?? 1;
        const candidates = await resolveRedeMuviXtreamEpisodeCandidates(Number(id), targetSeason, targetEpisode, language, signal, redeMuviXtreamLookup);
        const [primary, ...rest] = candidates;
        return { url: primary.url, format: primary.format, variants: primary.variants, name: primary.name, fallbacks: rest };
      }
      if (localAddonMovie) {
        if (language !== "pt") throw new Error("Esta versão de teste está disponível apenas em português.");
        return `/addon-local/stream/movie/${id}`;
      }
      if (localAddonTV) {
        if(seasonNum===undefined||episodeNum===undefined)throw new Error("Selecione um episódio.");
        if(!seriesSources?.episodes.some(item=>item.season===seasonNum&&item.episode===episodeNum&&item.language===language))throw new Error(CONTENT_UNAVAILABLE_MESSAGE);
        return `/addon-local/stream/tv/${id}/${seasonNum}/${episodeNum}`;
      }
      if (localAddonTest && type === "tv") throw new Error(CONTENT_UNAVAILABLE_MESSAGE);
      if (type === "movie") return resolveMovieStream(Number(id),language,signal);
      if (!details || seasonNum === undefined || episodeNum === undefined) throw new Error("Selecione uma temporada e um episódio.");
      return resolveEpisodeStream(Number(id),seasonNum,episodeNum,language,
        {title:getTitle(details),original_title:details.original_name,year:getYear(details)},absoluteEpisode(seasonNum,episodeNum),signal);
    },[id,type,details,absoluteEpisode,localAddonMovie,localAddonTV,seriesSources,useRedeMuviXtream,selectedSeason,redeMuviXtreamLookup,addonId]
  );
  const prepareLanguage=useCallback((language:MovieLanguage,signal?:AbortSignal): Promise<ResolvedStream>=>{
    if(diretoflixEnabled){if(!addonId)return Promise.reject(Error("Título sem identificação."));const media=type==="tv"?"series":"movie";return diretoflixSources(media,media==="series"?addonEpisodeKey:addonId,details?.original_language,signal).then(items=>selectAddonStream(items,language));}
    if(useRedeMuviXtream){
      if(type==="movie")return resolveRedeMuviXtreamMovieCandidates(Number(id),language,signal,redeMuviXtreamLookup).then(([p,...r])=>({url:p.url,format:p.format,variants:p.variants,name:p.name,fallbacks:r}));
      const targetSeason = player.seasonNum ?? selectedSeason ?? 1;
      const targetEpisode = player.episodeNum ?? 1;
      return resolveRedeMuviXtreamEpisodeCandidates(Number(id),targetSeason,targetEpisode,language,signal,redeMuviXtreamLookup).then(([p,...r])=>({url:p.url,format:p.format,variants:p.variants,name:p.name,fallbacks:r}));
    }
    if(localAddonMovie)return language==="pt"?Promise.resolve(`/addon-local/stream/movie/${id}`):Promise.reject(new Error("Idioma indisponível."));
    if(localAddonTV)return player.seasonNum&&player.episodeNum&&seriesSources?.episodes.some(item=>item.season===player.seasonNum&&item.episode===player.episodeNum&&item.language===language)?Promise.resolve(`/addon-local/stream/tv/${id}/${player.seasonNum}/${player.episodeNum}`):Promise.reject(new Error("Idioma indisponível."));
    if(localAddonTest&&type==="tv")return Promise.reject(new Error(CONTENT_UNAVAILABLE_MESSAGE));
    if(type==="movie")return prepareMovieStream(Number(id),language,signal);
    if(!details||player.seasonNum===undefined||player.episodeNum===undefined)return Promise.reject(new Error("Selecione um episódio."));
    return prepareEpisodeStream(Number(id),player.seasonNum,player.episodeNum,language,{title:getTitle(details),original_title:details.original_name,year:getYear(details)},absoluteEpisode(player.seasonNum,player.episodeNum),signal);
  },[id,type,details,player.seasonNum,player.episodeNum,absoluteEpisode,localAddonMovie,localAddonTV,seriesSources,useRedeMuviXtream,selectedSeason,redeMuviXtreamLookup,addonId,addonEpisodeKey]);
  const recordProgress = useCallback((position: {currentTime:number;duration:number;language:MovieLanguage;completed:boolean}) => {
    if (!details) return;
    playbackLanguageRef.current=position.language;
    saveWatchProgress({id:Number(id),type:type==="movie"?"movie":"tv",title:getTitle(details),poster_path:details.poster_path,backdrop_path:details.backdrop_path,
      season:player.seasonNum,episode:player.episodeNum,episode_title:player.seasonNum===selectedSeason?episodes.find(e=>e.episode_number===player.episodeNum)?.name:undefined,
      progress:0,...position});
  },[details,id,type,player.seasonNum,player.episodeNum,selectedSeason,episodes]);
  const findNextEpisode=useCallback(async()=>{
    if(type!=="tv"||player.seasonNum===undefined||player.episodeNum===undefined||!details)return undefined;
    const current=await loadSeason(player.seasonNum);
    let season=player.seasonNum,list=current;
    let next=current.filter(e=>e.episode_number>player.episodeNum!).sort((a,b)=>a.episode_number-b.episode_number)[0];
    if(!next){
      const following=details.seasons?.filter(s=>s.season_number>player.seasonNum!&&s.episode_count>0).sort((a,b)=>a.season_number-b.season_number)[0];
      if(!following)return undefined;
      season=following.season_number;list=await loadSeason(season);next=list.slice().sort((a,b)=>a.episode_number-b.episode_number)[0];
    }
    if(!next||(next.air_date&&next.air_date>new Date().toISOString().slice(0,10)))return undefined;
    return {from:playerKey,season,episode:next.episode_number,name:next.name,list};
  },[details,loadSeason,player.seasonNum,player.episodeNum,playerKey,type,seriesSources]);
  useEffect(()=>{
    let active=true;setNextState(null);
    if(player.open&&type==="tv"&&!embedPreview)void findNextEpisode().then(target=>{if(active)setNextState(target||null);}).catch(()=>{});
    return()=>{active=false;};
  },[findNextEpisode,player.open,type,embedPreview]);
  const prepareEpisode=useCallback((season:number,episode:number,language:MovieLanguage=playbackLanguageRef.current,force=false)=>{
    if(!details)return Promise.resolve(false);
    if(diretoflixEnabled){return addonId?diretoflixSources("series",addonId+":"+season+":"+episode,details.original_language).then(items=>items.some(v=>v.language===language)).catch(()=>false):Promise.resolve(false);}
    if(useRedeMuviXtream)return Promise.resolve(true);
    if(localAddonTV){
      if(!seriesSources?.episodes.some(item=>item.season===season&&item.episode===episode&&item.language===language))return Promise.resolve(false);
      return fetch(`/addon-local/resolve/tv/${id}/${season}/${episode}`).then(response=>response.ok).catch(()=>false);
    }
    if(localAddonTest&&type==="tv")return Promise.resolve(false);
    const key=`${id}:${season}:${episode}:${language}`,existing=warmRequests.current.get(key);
    if(!force&&existing&&existing.expires>Date.now())return existing.promise;
    const entry={promise:Promise.resolve(false) as Promise<boolean>,expires:Date.now()+300_000};
    entry.promise=prepareEpisodeStream(Number(id),season,episode,language,{title:getTitle(details),original_title:details.original_name,year:getYear(details)},absoluteEpisode(season,episode))
      .then(()=>true).catch(()=>{entry.expires=Date.now()+30_000;return false;});
    if(warmRequests.current.size>=24)warmRequests.current.delete(warmRequests.current.keys().next().value!);
    warmRequests.current.set(key,entry);return entry.promise;
  },[details,id,absoluteEpisode,localAddonTV,seriesSources,useRedeMuviXtream,addonId]);
  useEffect(()=>{
    if(diretoflixEnabled||embedPreview||useRedeMuviXtream||player.open||!details||details.id!==Number(id))return;
    if(type==="movie"){
      if(localAddonMovie)return;
      if(!audioOptions?.some(option=>option.id==="pt"&&option.available))return;
      let active=true;
      void prepareMovieStream(Number(id),"pt").then(()=>{if(active&&audioOptions.some(option=>option.id==="en"&&option.available))return prepareMovieStream(Number(id),"en");}).catch(()=>{});
      return()=>{active=false;};
    }
    if(!seriesSources)return;
    const previous=getWatchProgress(Number(id),"tv");
    const season=previous?.season||selectedSeason,episode=previous?.episode||1;
    const absolute=absoluteEpisode(season,episode);
    const available=seriesSources.episodes.filter(e=>(e.season===season&&e.episode===episode)||(e.season===null&&e.episode===absolute));
    const language=previous?.language||(available.some(e=>e.language==="pt")?"pt":"en");
    void prepareEpisode(season,episode,language);
  },[player.open,details,id,type,audioOptions,seriesSources,selectedSeason,absoluteEpisode,prepareEpisode,localAddonMovie,embedPreview,useRedeMuviXtream]);
  const activeLanguage=savedProgress?.season===player.seasonNum&&savedProgress?.episode===player.episodeNum?savedProgress?.language||player.language||"pt":player.language||"pt";
  const nextNearEnd=!!savedProgress?.duration&&savedProgress.duration-(savedProgress.currentTime||0)<=120;
  useEffect(()=>{
    let active=true;let timer:ReturnType<typeof setTimeout>;
    if(!player.open||!nextEpisode||startedKey!==playerKey){setNextPreparing(false);return;}
    const run=(force=false)=>{
      setNextPreparing(true);
      void prepareEpisode(nextEpisode.season,nextEpisode.episode,activeLanguage,force).then(ready=>{
        if(!active)return;setNextPreparing(false);
        timer=setTimeout(()=>run(),ready?180_000:30_000);
      });
    };
    run(nextNearEnd);
    return()=>{active=false;clearTimeout(timer);};
  },[player.open,nextEpisode,prepareEpisode,activeLanguage,nextNearEnd,startedKey,playerKey]);
  const advanceEpisode=useCallback(async()=>{
    const request=transitionRef.current;
    const target=nextEpisode||await findNextEpisode();
    if(!target||request!==transitionRef.current)return;
    setSelectedSeason(target.season);setEpisodes(target.list);
    openPlayer(target.season,target.episode,false);
  },[nextEpisode,findNextEpisode,openPlayer]);
  const episodeAudioOptions: MovieLanguageOption[] | undefined = diretoflixEnabled ? addonAudioOptions(addonEpisode?.key===addonEpisodeKey?addonEpisode.items:[]) : useRedeMuviXtream ? [
    { id: "pt", label: "Português (Dublado)", version: "dublado", audio_language: "pt", available: true },
    { id: "en", label: "Original (Legendado)", version: "legendado", audio_language: details?.original_language || "en", available: true },
  ] : type==="tv"&&seriesSources ? (["pt","en"] as const).map(language=>({
    id:language,label:language==="pt"?"Português (Dublado)":"Original (Legendado)",version:language==="pt"?"dublado":"legendado",audio_language:language==="pt"?"pt":details?.original_language || "original",
    available:seriesSources.episodes.some(e=>e.language===language&&((e.season===player.seasonNum&&e.episode===player.episodeNum)||(e.season===null&&e.episode===absoluteEpisode(player.seasonNum||1,player.episodeNum||1))))
  })) : undefined;

  useEffect(() => {
    const entry = `${type}:${id}`;
    if (loading || details?.id !== Number(id) || enteredTitle.current === entry) return;
    enteredTitle.current = entry;
    if (navigationType !== "POP" && document.documentElement.dataset.input === "remote" && !player.open && !searchParams.has("resume")) backButton.current?.focus({preventScroll:true});
  }, [loading, details, id, type, navigationType, player.open, searchParams]);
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
  const watchSeason = filteredSeasons.some(s => s.season_number === selectedSeason) ? selectedSeason : (filteredSeasons[0]?.season_number ?? 1);
  const sourceCheckReady = diretoflixEnabled ? (type!=="tv" || addonEpisode?.key===addonEpisodeKey) : useRedeMuviXtream || redeMovie || ((!localAddonTest || localProbeResolvedKey === `${type}:${id}`)
    && (!localAddonTV || seriesLookupResolvedKey === `${id}:addon`));
  const addonTVUnavailable = localAddonTest && type === "tv" && localProbeResolvedKey === `${type}:${id}` && !localAddonTV;
  const availableEpisodes = episodes.filter(episode => episodeHasSource(watchSeason, episode.episode_number));
  const watchEpisode = availableEpisodes[0]?.episode_number ?? episodes[0]?.episode_number ?? 1;
  const resumeAvailable = !embedPreview && savedProgress && !savedProgress.completed && savedProgress.progress < 100 && (type === "movie" ? movieHasSource : episodeHasSource(savedProgress.season || watchSeason, savedProgress.episode || 1));
  const canWatch = embedPreview || (!addonTVUnavailable && (type === "movie" ? movieHasSource : !!resumeAvailable || tvPending || (!episodeListLoading && availableEpisodes.length > 0)));
  const sourceChecking = !embedPreview && (!diretoflixEnabled || type==="movie") && (type === "movie" ? movieLookupResolvedKey !== id : !addonTVUnavailable && seriesLookupResolvedKey !== `${id}:${localAddonTV ? "addon" : "legacy"}`);
  const showPlatforms = (event: {currentTarget: HTMLButtonElement}) => {
    titleInfoOrigin.current = event.currentTarget;
    setShowTitleInfo(true);
  };
  const startFrom = (origin:HTMLElement, season?:number, episode?:number, allowUnlisted = false) => {
    playerOrigin.current=origin;
    openPlayer(season,episode,true,allowUnlisted);
  };

  return (
    <div className="title-detail-page min-h-screen bg-background text-foreground overflow-x-hidden">
      <div className="fixed top-0 left-0 right-0 z-50">
        <Navbar />
      </div>

      {/* Player Modal with Tabs */}
      {player.open && embedPreview && (
        <RedeMuviDialog key={playerKey} item={{...details, media_type: type}} fullscreen onClose={closePlayer}
          selection={type === "tv" ? {season: player.seasonNum || 1, episode: player.episodeNum || 1} : undefined} />
      )}
      {player.open && !embedPreview && (
        <div className="fixed inset-0 z-[60] bg-black flex items-center justify-center">
          {!sourceCheckReady ? <div role="status" aria-label="Preparando vídeo" className="flex h-full w-full items-center justify-center">
            <button type="button" onClick={closePlayer} className="absolute left-5 top-5 rounded-full border border-white/20 p-3 text-white" aria-label="Voltar"><X size={20}/></button>
            <Loader2 className="h-9 w-9 animate-spin text-primary" aria-hidden="true" />
          </div> : (diretoflixEnabled && type==="tv" && !addonEpisode?.items.length) || (localAddonTV && seriesLookupError) ? <div role="alert" className="flex h-full w-full flex-col items-center justify-center gap-5 px-6 text-center text-white">
            <button type="button" onClick={closePlayer} className="absolute left-5 top-5 rounded-full border border-white/20 p-3" aria-label="Voltar"><X size={20}/></button>
            <p className="max-w-md text-lg font-semibold">{diretoflixEnabled && addonEpisode?.restricted ? "As fontes encontradas exigem um cliente autorizado pelo fornecedor. Nenhuma versão compatível com este navegador foi encontrada." : CONTENT_UNAVAILABLE_MESSAGE}</p>
            <button type="button" onClick={()=>{setLocalProbeResolvedKey(null);setSeriesLookupResolvedKey(null);setAddonEpisode(null);void retrySource();}} className="rounded-full border border-white/25 px-5 py-2 text-sm hover:border-primary">Tentar novamente</button>
          </div> : <div className="w-full h-full">
            <IPTVPlayer
              key={`${type}-${id}-${sourceRetry}`}
              playbackKey={playerKey}
              contentTitle={title}
              year={year}
              source={player.source}
              season={player.seasonNum}
              episode={player.episodeNum}
              getStreamUrl={getPlayerUrl}
              onPrepareLanguage={prepareLanguage}
              certification={certification}
              onClose={closePlayer}
              preferFullHD={diretoflixEnabled}
              unavailableSources={type==='movie'?blockedMovieSources:addonEpisode?.blocked}
              onRetry={diretoflixEnabled || useRedeMuviXtream || redeMovie || type === "tv" ? () => void retrySource() : undefined}
              audioOptions={type === "movie" ? audioOptions : episodeAudioOptions}
              subtitleType={type==="tv"?"series":"movie"}
              subtitleId={subtitleMediaId(details.external_ids?.imdb_id || details.imdb_id, type==="tv"?player.seasonNum:undefined,type==="tv"?player.episodeNum:undefined)}
              initialTime={player.initialTime}
              initialLanguage={player.language}
              onProgress={recordProgress}
              onEnded={advanceEpisode}
              onPlaybackStarted={()=>setStartedKey(playerKey)}
            />
          </div>}
        </div>
      )}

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
              {canWatch ? <button type="button" onClick={event => resumeAvailable ? startFrom(event.currentTarget, type === "movie" ? undefined : (savedProgress!.season || watchSeason), type === "movie" ? undefined : (savedProgress!.episode || watchEpisode)) : startFrom(event.currentTarget, type === "movie" ? undefined : watchSeason, type === "movie" ? undefined : watchEpisode)} className="detail-action detail-action-primary">
                <Play className="w-5 h-5 fill-current" aria-hidden="true" /> {diretoflixEnabled && type==="tv" ? "Verificar fonte" : resumeAvailable ? "Continuar Assistindo" : "Assistir"}
              </button> : <button type="button" className="detail-action detail-action-primary" onClick={event => startFrom(event.currentTarget, type === "movie" ? undefined : watchSeason, type === "movie" ? undefined : watchEpisode, true)}>
                <Play className="w-5 h-5 fill-current" aria-hidden="true" /> Assistir
              </button>}
              {/* The trailer remains actionable even when there is no verified video. */}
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
              {!canWatch && <p className="detail-source-note" role="status">{sourceChecking ? "Consultando fontes de reprodução." : restrictedMovieSources ? "Nenhuma fonte compatível com este navegador; algumas exigem autorização do fornecedor." : "Sem fonte de reprodução confirmada na MOX."}</p>}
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
            {!episodeListLoading && !episodeListError && episodes.length>0 && availableEpisodes.length<episodes.length && <div className="episode-availability-notice" role="status"><Info size={19} aria-hidden="true"/><span>{sourceChecking ? "Consultando as fontes desta temporada." : availableEpisodes.length===0 ? "Nenhum episódio desta temporada tem uma fonte de reprodução confirmada na MOX." : "Apenas os episódios destacados têm uma fonte de reprodução confirmada."}</span>{!sourceChecking && <button type="button" onClick={showPlatforms}>Onde assistir</button>}</div>}
            <div className="detail-episode-grid" aria-busy={episodeListLoading}>
              {episodeListLoading ? <><span className="sr-only" role="status">Carregando episódios.</span><EpisodeSkeletons/></> : episodeListError ? <CatalogNotice className="detail-episode-notice" onRetry={()=>void loadSeasonIntoList(selectedSeason)}>Não foi possível carregar os episódios desta temporada.</CatalogNotice> : episodes.length ? episodes.map(ep => <AvailableEpisodeCard key={ep.id} episode={ep} season={selectedSeason} playable={episodeHasSource(selectedSeason, ep.episode_number)} checkingOnPlay={diretoflixEnabled} progress={savedProgress?.season===selectedSeason && savedProgress?.episode===ep.episode_number && !savedProgress.completed ? savedProgress.progress : undefined} onPlay={(season,episode,origin)=>startFrom(origin,season,episode)} />) : <p className="detail-section-note">Nenhum episódio encontrado para esta temporada.</p>}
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
