import { chooseHlsEngine, tryMediaPlay } from "@/lib/player-engine";
import { qualityEntries, preferredLevel } from "@/lib/player-quality";
import { CONTENT_UNAVAILABLE_MESSAGE } from "@/lib/player-types";
import { useEffect, useRef, useState, useCallback } from "react";
import { connectYouTube, type TrailerPlayer } from "@/lib/youtube";
import type Hls from "hls.js";
import type { MovieLanguage, MovieLanguageOption } from "@/lib/player-types";
import { SubtitlePanel, usePlayerSubtitles } from "@/components/PlayerSubtitles";
import AdBreak from "@/components/AdBreak";
import EpisodePanel from "@/components/EpisodePanel";
import { posterUrl } from "@/lib/tmdb";
import type { NextEpisode } from "@/hooks/useEpisodeGuide";
import { AD_MID_ROLL_SECONDS, AD_MIN_REMAINING_SECONDS, adsEnabled, pickAds, type AdBreakKind, type AdCreative } from "@/lib/ads";
import {
  Loader2,
  AlertTriangle,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Subtitles,
  Languages,
  Settings2,
  ArrowLeft,
  SkipForward,
  ListVideo,
} from "lucide-react";

function levelLabel(l: { width: number; height: number }) {
  if (l.width >= 3800 || l.height >= 2100) return "4K";
  return `${l.height}p`;
}
function audioTrackLabel(t: { name?: string; lang?: string; id: number }) {
  const name = (t.name ?? "").trim(); const lang = (t.lang ?? "").trim();
  let label = name && name.toLowerCase() !== lang.toLowerCase() ? name : "";
  if (!label && lang) { try { label = new Intl.DisplayNames(["pt-BR"], { type: "language" }).of(lang) ?? lang; } catch { label = lang; } }
  if (!label) label = `Faixa ${t.id + 1}`;
  if (/^dubbing$/i.test(label)) label = "Dublagem";
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Nos segundos finais, o player oferece o próximo episódio. */
const NEXT_EPISODE_SECONDS = 15;

type StreamFormat = "hls" | "mp4";
export interface StreamVariant {
  quality: string;
  url: string;
  format?: StreamFormat;
}
export interface StreamCandidate {
  url: string;
  format?: StreamFormat;
  variants?: StreamVariant[];
  name?: string;
  quality?: number | null;
}
export type ResolvedStream = string | (StreamCandidate & { fallbacks?: StreamCandidate[] });

function unpackStream(resolved: ResolvedStream | null | undefined): (StreamCandidate & { fallbacks?: StreamCandidate[] }) | null {
  if (!resolved) return null;
  if (typeof resolved === "string") return resolved ? { url: resolved } : null;
  return resolved.url ? { url: resolved.url, format: resolved.format, variants: resolved.variants, name: resolved.name, quality: resolved.quality, fallbacks: resolved.fallbacks } : null;
}

interface PlayerOptions {
  contentTitle: string;
  year?: string;
  coverUrl?: string | null;
  source: string;
  season?: number;
  episode?: number;
  getStreamUrl: (
    source: string,
    sNum?: number,
    eNum?: number,
    language?: MovieLanguage,
    signal?: AbortSignal
  ) => Promise<ResolvedStream>;
  onPrepareLanguage?: (language:MovieLanguage, signal?:AbortSignal)=>Promise<ResolvedStream>;
  certification?: string;
  credit?: string | null;
  onClose?: () => void;
  onRetry?: () => void;
  liveMode?: boolean;
  channelNumber?: number;
  audioOptions?: MovieLanguageOption[];
  preferFullHD?: boolean;
  subtitleId?: string;
  subtitleType?: "movie"|"series";
  initialTime?: number;
  initialLanguage?: MovieLanguage;
  onProgress?: (progress: { currentTime: number; duration: number; language: MovieLanguage; completed: boolean }) => void;
  onEnded?: () => void | Promise<void>;
  onPlaybackStarted?:()=>void;
  episodeGuide?: Omit<React.ComponentProps<typeof EpisodePanel>, "onClose">;
  nextEpisode?: NextEpisode;
  onNextEpisode?: () => void;
  playbackKey?: string;
}

type VideoPlayerProps = (PlayerOptions & { youtubeId?: never }) |
  (Omit<PlayerOptions, "getStreamUrl"> & { youtubeId: string; getStreamUrl?: never });

export default function VideoPlayer({
  youtubeId,
  coverUrl,
  contentTitle,
  year,
  source,
  season,
  episode,
  getStreamUrl,
  onPrepareLanguage,
  certification,
  credit,
  onClose,
  onRetry,
  liveMode = false,
  channelNumber,
  audioOptions,
  preferFullHD = false,
  subtitleId,
  subtitleType = "movie",
  initialTime = 0,
  initialLanguage = "pt",
  onProgress,
  onEnded,
  onPlaybackStarted,
  episodeGuide,
  nextEpisode,
  onNextEpisode,
  playbackKey: providedKey,
}: VideoPlayerProps) {
  const playbackKey=providedKey || `${source}:${season || 0}:${episode || 0}`;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleError, setVisibleError] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamFormat, setStreamFormat] = useState<StreamFormat | undefined>(undefined);
  const [qualityVariants, setQualityVariants] = useState<StreamVariant[]>([]);
  const fallbacksRef = useRef<StreamCandidate[]>([]);
  const [sourceChoices,setSourceChoices]=useState<StreamCandidate[]>([]);
  const [videoHeight,setVideoHeight]=useState(0);
  const [playbackEngine,setPlaybackEngine]=useState<"native"|"hls.js"|null>(null);
  const [playbackDiagnostic,setPlaybackDiagnostic]=useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.6);
  const [isMuted, setIsMuted] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [showSpinner,setShowSpinner]=useState(false);
  const [bufferedSeconds, setBufferedSeconds] = useState(0);
  // Intervalos de anúncio: só em filmes/episódios (nunca no trailer nem na TV ao vivo) e só no plano com anúncios.
  const [adBreak, setAdBreak] = useState<{ kind: AdBreakKind; ads: AdCreative[] } | null>(null);
  const adRef = useRef({ active: false, enabled: false, nextMid: AD_MID_ROLL_SECONDS, preKey: "", begin: (_kind: AdBreakKind) => {} });
  adRef.current.enabled = !youtubeId && !liveMode && adsEnabled();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [switchingLanguage,setSwitchingLanguage]=useState<MovieLanguage|null>(null);
  const [languageError,setLanguageError]=useState<string|null>(null);
  const switchController=useRef<AbortController|null>(null);
  const languageURLs=useRef(new Map<string,StreamCandidate & {fallbacks?:StreamCandidate[];expires:number}>());
  const languageWarm=useRef(new Map<string,Promise<StreamCandidate & {fallbacks?:StreamCandidate[]}>>());
  const languagePreparationControllers=useRef(new Set<AbortController>());
  const [playbackStarted,setPlaybackStarted]=useState(false);
  const [showAudioMenu, setShowAudioMenu] = useState(false);
  const [showSubMenu, setShowSubMenu] = useState(false);
  const captions = usePlayerSubtitles(subtitleType, subtitleId, showSubMenu, currentTime);
  // Vídeos em HLS: qualidades e faixas de áudio vêm do próprio vídeo (hls.js).
  const hlsRef = useRef<Hls | null>(null);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [rate, setRate] = useState(1);
  const [hlsLevels, setHlsLevels] = useState<{ index: number; width: number; height: number; bitrate: number }[]>([]);
  const [activeLevel, setActiveLevel] = useState(-1);
  const [chosenLevel, setChosenLevel] = useState(-1);
  const [hlsAudio, setHlsAudio] = useState<{ id: number; label: string }[]>([]);
  const [hlsAudioId, setHlsAudioId] = useState(0);
  const [audioSelection,setAudioSelection]=useState({key:playbackKey,value:initialLanguage});
  const language=audioSelection.key===playbackKey?audioSelection.value:initialLanguage;
  const setLanguage=(value:MovieLanguage)=>setAudioSelection({key:playbackKey,value});
  const [autoplayBlocked,setAutoplayBlocked]=useState(false);
  const [coverDismissed,setCoverDismissed]=useState(false);
  useEffect(()=>{if(isPlaying)setCoverDismissed(true);},[isPlaying]);
  const [streamRevision, setStreamRevision] = useState(0);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const youtube = useRef<TrailerPlayer | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef = useRef(false);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(isMuted);
  const resumeTimeRef = useRef(initialTime);
  const [showEpisodes, setShowEpisodes] = useState(false);
  const [creditsKey, setCreditsKey] = useState("");
  const watchingCredits = creditsKey === playbackKey;
  const finish = nextEpisode && onNextEpisode && !watchingCredits ? onNextEpisode : onEnded;
  const callbacksRef = useRef({onProgress,onEnded:finish,language,onPlaybackStarted});
  callbacksRef.current = {onProgress,onEnded:finish,language,onPlaybackStarted};
  const requestedKeyRef=useRef(playbackKey);
  requestedKeyRef.current=playbackKey;
  const lastKeyRef=useRef(playbackKey);
  const selectionRef=useRef({key:playbackKey,language,onProgress});
  const transitioningRef=useRef(false);
  const playAttemptRef = useRef(0);
  const requestMediaPlay = useCallback((video: HTMLVideoElement) => {
    const attempt = ++playAttemptRef.current;
    void tryMediaPlay(video).then(result => {
      if (attempt !== playAttemptRef.current || videoRef.current !== video || transitioningRef.current) return;
      if (result === "playing") { setAutoplayBlocked(false); return; }
      if (result === "interrupted") return;
      setIsBuffering(false);
      setAutoplayBlocked(result === "blocked");
      // Media/HLS error handlers own source fallback and detailed diagnostics.
      if (result !== "blocked" && !video.error) setError(previous => previous ?? "Não foi possível iniciar a reprodução. Tente novamente.");
    });
  }, []);

  useEffect(() => {
    volumeRef.current = volume;
    mutedRef.current = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    if (!error) { setVisibleError(null); return; }
    if (liveMode) { setVisibleError(error); return; }
    setVisibleError(null);
    const timer = setTimeout(() => setVisibleError(error), 900);
    return () => clearTimeout(timer);
  }, [error, liveMode]);

  const clearHideTimeout = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimeout();
    if (isPlayingRef.current) {
      timeoutRef.current = setTimeout(() => {
        if (containerRef.current?.querySelector(".mox-subtitles-panel")) return;
        if (document.documentElement.dataset.input === "remote" && containerRef.current?.contains(document.activeElement) && document.activeElement?.tagName === "BUTTON") return;
        setShowOverlay(false);
        setShowAudioMenu(false);
        setShowSubMenu(false);
      }, 3000);
    }
  }, [clearHideTimeout]);

  const handleActivity = useCallback(() => {
    setShowOverlay(true);
    scheduleHide();
  }, [scheduleHide]);

  // Trailer (YouTube): o estado de reprodução chega por mensagens, então sincroniza o auto-ocultar aqui.
  useEffect(() => {
    if (!youtubeId) return;
    isPlayingRef.current = isPlaying;
    if (isPlaying) scheduleHide();
    else { clearHideTimeout(); setShowOverlay(true); }
  }, [youtubeId, isPlaying, scheduleHide, clearHideTimeout]);

  // Both sources use the same MOX controls. Trailers never enter the film progress history.
  useEffect(() => {
    if (!youtubeId || !frameRef.current) return;
    const disconnect = connectYouTube(frameRef.current, player => {
      youtube.current = player;
      const state = player.getPlayerState();
      setLoading(false);
      setIsPlaying(state === 1 || state === 3);
      setDuration(player.getDuration() || 0);
      setCurrentTime(player.getCurrentTime() || 0);
      setVolume((player.getVolume() ?? 100) / 100);
      setIsMuted(player.isMuted());
    }, () => {
      setLoading(false);
      setError("Não foi possível carregar o trailer.");
    });
    return () => {
      disconnect();
      youtube.current = null;
    };
  }, [youtubeId]);

  useEffect(() => {
    const root = containerRef.current;
    if (youtubeId && !loading && root?.querySelector("[data-dialog-close]") === document.activeElement) {
      root.querySelector<HTMLButtonElement>(".premium-play-toggle")?.focus({ preventScroll: true });
    }
  }, [youtubeId, loading]);

  /* ================= STREAM ================= */

  useEffect(() => {
    if (youtubeId) return;
    let active = true;
    const controller = new AbortController();
    const progressCallback=callbacksRef.current.onProgress;
    transitioningRef.current=true;
    if(lastKeyRef.current!==playbackKey){
      lastKeyRef.current=playbackKey;resumeTimeRef.current=initialTime;setPlaybackStarted(false);
      setCurrentTime(initialTime);setDuration(0);
      adRef.current.active=false;setAdBreak(null);
    }

    async function load() {
      setLoading(true);
      setError(null);
      setAutoplayBlocked(false);
      playAttemptRef.current++;
      videoRef.current?.pause();
      setIsPlaying(false);
      setIsBuffering(true);

      setBufferedSeconds(0);

      try {
        const key=`${playbackKey}:${language}`,cached=languageURLs.current.get(key);
        const resolved = cached && cached.expires > Date.now()
          ? { url: cached.url, format: cached.format, variants: cached.variants, name: cached.name, quality: cached.quality, fallbacks: cached.fallbacks }
          : unpackStream(await getStreamUrl(source, season, episode, language, controller.signal));
        if(resolved?.url){if(languageURLs.current.size>8)languageURLs.current.clear();languageURLs.current.set(key,{url:resolved.url,format:resolved.format,variants:resolved.variants,name:resolved.name,quality:resolved.quality,fallbacks:resolved.fallbacks,expires:Date.now()+240_000});}
        if (!active) return;

        if (!resolved?.url) {
          setError(CONTENT_UNAVAILABLE_MESSAGE);
        } else {
          selectionRef.current={key:playbackKey,language,onProgress:progressCallback};
          transitioningRef.current=false;
          setStreamUrl(resolved.url);
          setStreamFormat(resolved.format);
          setQualityVariants(resolved.variants ?? []);
          setSourceChoices([resolved,...(resolved.fallbacks??[])]);
          fallbacksRef.current = resolved.fallbacks ? [...resolved.fallbacks] : [];
          setStreamRevision((value) => value + 1);
        }
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : "Erro ao carregar stream.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [youtubeId, getStreamUrl, source, season, episode, language, playbackKey, initialTime]);

  /* ================= VIDEO EVENTS ================= */

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;
    const selection=selectionRef.current;
    let metadataLoaded = false;
    let switchingSource=false;
    let recoveryAttempts=0;
    let startupTimer: ReturnType<typeof setTimeout> | undefined;
    const clearStartup=()=>{if(startupTimer)clearTimeout(startupTimer);};
    setVideoHeight(0);
    setPlaybackEngine(null);
    setPlaybackDiagnostic("");
    let lastSaved = 0;
    let endedHandled = false;
    const checkpoint = (completed = false) => {
      if (liveMode || !metadataLoaded || !Number.isFinite(video.duration) || video.duration <= 0) return;
      lastSaved = Date.now();
      selection.onProgress?.({currentTime:video.currentTime,duration:video.duration,language:selection.language,completed:completed||endedHandled});
    };

    const onLoaded = () => {
      if(transitioningRef.current||selection.key!==requestedKeyRef.current)return;
      clearStartup();
      setVideoHeight(video.videoHeight);
      metadataLoaded = true;
      setDuration(video.duration || 0);
      video.volume = volumeRef.current;
      video.muted = mutedRef.current;
      if (!liveMode) {
        const target=Number.isFinite(resumeTimeRef.current)?Math.max(0,resumeTimeRef.current):0;
        if(Number.isFinite(video.duration)&&video.duration>0) video.currentTime = Math.min(target, Math.max(0, video.duration - 0.25));
        resumeTimeRef.current = 0;
      }
      const ad = adRef.current;
      if (ad.enabled && ad.preKey !== selection.key) {
        ad.preKey = selection.key;
        ad.nextMid = video.currentTime + AD_MID_ROLL_SECONDS;
        setIsBuffering(false);
        ad.begin("pre");
        return;
      }
      requestMediaPlay(video);
    };

    const updateBuffer = () => {
      let bufferedAhead = 0;
      for (let index = 0; index < video.buffered.length; index += 1) {
        const start = video.buffered.start(index);
        const end = video.buffered.end(index);
        if (end >= video.currentTime && start <= video.currentTime + 5) {
          bufferedAhead = Math.max(bufferedAhead, end - Math.max(video.currentTime, start));
        }
      }
      setBufferedSeconds(Math.max(0, bufferedAhead));
    };
    const onTime = () => {
      if(selection.key!==requestedKeyRef.current)return;
      setCurrentTime(video.currentTime);
      updateBuffer();
      if (Date.now()-lastSaved >= 5000) checkpoint();
      const ad = adRef.current;
      if (ad.enabled && !ad.active && !video.seeking && !video.paused && video.currentTime >= ad.nextMid && Number.isFinite(video.duration) && video.duration - video.currentTime > AD_MIN_REMAINING_SECONDS) { ad.begin("mid"); return; }
      if(!video.seeking&&!video.paused&&!video.error&&Number.isFinite(video.duration)&&video.duration>1&&video.duration-video.currentTime<=0.15)onFinished();
    };
    const onPlay = () => {
      setIsPlaying(true);
      isPlayingRef.current = true;
      scheduleHide();
    };
    const onPause = () => {
      checkpoint(video.ended);
      setIsPlaying(false);
      isPlayingRef.current = false;
      setShowOverlay(true);
      clearHideTimeout();
    };
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => {
      if(selection.key!==requestedKeyRef.current||transitioningRef.current)return;
      setPlaybackStarted(true);
      callbacksRef.current.onPlaybackStarted?.();
      setAutoplayBlocked(false);
      setIsBuffering(false);

    };
    const tryNextFallback = () => {
      if(switchingSource)return true;
      const next = fallbacksRef.current.shift();
      if (!next?.url) return false;
      switchingSource=true;
      playAttemptRef.current++;
      clearStartup();
      resumeTimeRef.current = video.currentTime || resumeTimeRef.current;
      setIsBuffering(true);
      setError(null);
      setStreamUrl(next.url);
      setStreamFormat(next.format);
      setQualityVariants(next.variants ?? []);
      setStreamRevision((v) => v + 1);
      return true;
    };
    const onError = () => {
      clearStartup();
      if (tryNextFallback()) return;
      if(preferFullHD)setPlaybackDiagnostic(video.error ? "Erro de mídia "+video.error.code : "Tempo limite de carregamento; nenhum metadado recebido.");
      setIsBuffering(false);
      setError(liveMode ? "Não foi possível reproduzir este canal. Verifique se o sinal está ativo e se o formato é compatível." : preferFullHD ? "A fonte não pôde iniciar neste navegador. Pode haver bloqueio de acesso (CORS), link expirado ou formato incompatível. Tente outra fonte, se disponível." : "Não foi possível reproduzir esta versão do vídeo. Tente novamente ou selecione outro idioma.");
    };
    const onSeeked = () => checkpoint();
    const onPageHide = () => checkpoint();
    const onVisibility = () => { if (document.visibilityState === "hidden") checkpoint(); };
    const onFinished = () => {
      if (endedHandled || liveMode || transitioningRef.current || selection.key!==requestedKeyRef.current) return;
      endedHandled = true;
      checkpoint(true);
      Promise.resolve(callbacksRef.current.onEnded?.()).catch((error: unknown) => {
        if (!disposed) setError(error instanceof Error ? error.message : "Não foi possível abrir o próximo episódio.");
      });
    };

    const onResize=()=>setVideoHeight(video.videoHeight);
    video.addEventListener("resize",onResize);
    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("progress", updateBuffer);
    video.addEventListener("durationchange", updateBuffer);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("stalled", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("ended", onFinished);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);

    let hls: Hls | null = null;
    let disposed = false;
    if(preferFullHD)startupTimer=setTimeout(()=>{if(!disposed&&!metadataLoaded)onError();},20000);
    // Prefer declared format ("hls" | "mp4") when provided; never guess by URL extension when format is known.
    const isHlsStream = streamFormat ? streamFormat === "hls" : /\.m3u8(?:$|[?#])/i.test(streamUrl);
    const attachStream = async () => {
      if (isHlsStream) {
        const { default: HlsPlayer } = await import("hls.js");
        if (disposed) return;
        const engine = chooseHlsEngine(HlsPlayer.isSupported(), video);
        if (engine === "hls.js") {
          setPlaybackEngine("hls.js");
          hls = new HlsPlayer({
            maxBufferLength: liveMode ? 20 : 30,
            maxMaxBufferLength: liveMode ? 45 : 60,
            backBufferLength: liveMode ? 15 : 30,
            maxBufferHole: 0.5,
            startFragPrefetch: true,
            ...(liveMode ? {} : { abrEwmaDefaultEstimate: 1_500_000 }),
          });
          hls.on(HlsPlayer.Events.MEDIA_ATTACHED, () => hls?.loadSource(streamUrl));
          hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
            if (!data.fatal) return;
            if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && (!preferFullHD || recoveryAttempts++<1)) {
              hls?.recoverMediaError();
              return;
            }
            if (tryNextFallback()) {
              hls?.destroy();
              return;
            }
            clearStartup();
            if(preferFullHD)setPlaybackDiagnostic("HLS: "+String(data.details||data.type)+(data.response?.code ? " · HTTP "+data.response.code : " · sem resposta HTTP acessível"));
            setIsBuffering(false);
            if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
              setError(liveMode ? "Falha ao receber o sinal. Verifique sua conexão ou tente outro canal." : preferFullHD ? "O servidor de vídeo não respondeu ao navegador. O acesso pode estar bloqueado por CORS ou a URL pode ter expirado. Tente outra fonte, se disponível." : "Não foi possível carregar este vídeo. Tente novamente.");
            } else {
              setError(liveMode ? "Este canal não pôde ser reproduzido neste navegador." : "Este vídeo não pôde ser reproduzido neste navegador.");
              hls?.destroy();
            }
          });
          hlsRef.current = hls;
          hls.on(HlsPlayer.Events.MANIFEST_PARSED, (_e, data) => {
            const levels = data.levels.map((l, index) => ({ index, width: l.width, height: l.height, bitrate: l.bitrate }));
            if(preferFullHD && hls){const preferred=preferredLevel(levels);if(preferred){hls.startLevel=preferred.index;hls.autoLevelCapping=preferred.index;}setHlsLevels(levels);setChosenLevel(-1);return;}
            setHlsLevels(levels.length > 1 ? levels : []);
            let saved = -1;
            try { const h = Number(localStorage.getItem("mox.player.quality")); if (h) saved = levels.find(l => l.height === h)?.index ?? -1; } catch { /* storage blocked */ }
            if (saved >= 0 && hls) hls.currentLevel = saved;
            setChosenLevel(saved);
          });
          hls.on(HlsPlayer.Events.LEVEL_SWITCHED, (_e, data) => setActiveLevel(data.level));
          const readAudio = () => {
            const tracks = hls?.audioTracks ?? [];
            if(preferFullHD && hls){
              const requested=selection.language==="pt"?/^(?:pt[-_]br|pob)$/i:/^(?:en(?:[-_][a-z]{2})?|eng)$/i;
              const match=tracks.find(t=>requested.test(t.lang||""));
              if(match && hls.audioTrack!==match.id)hls.audioTrack=match.id;
              setHlsAudio([]);
            } else setHlsAudio(tracks.length > 1 ? tracks.map(t => ({ id: t.id, label: audioTrackLabel(t) })) : []);
            setHlsAudioId(hls?.audioTrack ?? 0);
          };
          hls.on(HlsPlayer.Events.AUDIO_TRACKS_UPDATED, readAudio);
          hls.on(HlsPlayer.Events.AUDIO_TRACK_SWITCHED, (_e, data) => setHlsAudioId(data.id));
          hls.attachMedia(video);
          return;
        }
        if (engine === "unsupported") {
          clearStartup();
          if (tryNextFallback()) return;
          setIsBuffering(false);
          setPlaybackDiagnostic("HLS indisponível: sem suporte a MSE/codec ou HLS nativo.");
          setError("Este navegador não oferece suporte à reprodução HLS.");
          return;
        }
      }

      setPlaybackEngine("native");
      video.src = streamUrl;
      video.load();
    };
    void attachStream().catch(() => {
      if (!disposed) {
        if(preferFullHD){onError();return;}
        setIsBuffering(false);
        setError("Não foi possível iniciar a reprodução deste canal.");
      }
    });

    return () => {
      disposed = true;
      playAttemptRef.current++;
      clearStartup();
      video.removeEventListener("resize",onResize);
      checkpoint(video.ended);
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("progress", updateBuffer);
      video.removeEventListener("durationchange", updateBuffer);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("stalled", onWaiting);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("ended", onFinished);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      hls?.destroy();
      hlsRef.current = null;
      setHlsLevels([]); setHlsAudio([]); setActiveLevel(-1); setChosenLevel(-1); setShowQualityMenu(false);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [streamUrl, streamFormat, streamRevision, liveMode, preferFullHD, scheduleHide, clearHideTimeout, requestMediaPlay]);

  useEffect(()=>{
    if(error||(!loading&&!isBuffering)){setShowSpinner(false);return;}
    const timer=setTimeout(()=>setShowSpinner(true),650);
    return()=>clearTimeout(timer);
  },[loading,isBuffering,error]);

  /* ================= FULLSCREEN ================= */

  useEffect(() => {
    const d = document as Document & { webkitFullscreenElement?: Element; mozFullScreenElement?: Element; msFullscreenElement?: Element };
    const onFsChange = () => setIsFullscreen(!!(document.fullscreenElement || d.webkitFullscreenElement || d.mozFullScreenElement || d.msFullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  /* ================= OVERLAY AUTO-HIDE ================= */

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onMove = () => handleActivity();
    container.addEventListener("mousemove", onMove);
    container.addEventListener("touchstart", onMove);
    return () => {
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("touchstart", onMove);
    };
  }, [handleActivity]);

  /* ================= KEYBOARD ================= */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (adRef.current.active && [" ", "k", "j", "l", "m", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) { e.preventDefault(); return; }
      if (!(target instanceof Element) || (!youtubeId && target.closest('[role="dialog"]')) ||
          target.matches("input,select,textarea,button")) return;
      if (
        !containerRef.current?.contains(document.activeElement) &&
        document.activeElement !== document.body
      )
        return;

      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          jump(-10);
          break;
        case "ArrowRight":
          e.preventDefault();
          jump(10);
          break;
        case "ArrowUp":
          e.preventDefault();
          changeVolume(Math.min(1, volume + 0.1));
          break;
        case "ArrowDown":
          e.preventDefault();
          changeVolume(Math.max(0, volume - 0.1));
          break;
        case "f":
          e.preventDefault();
          handleFullscreen();
          break;
        case "m":
          e.preventDefault();
          toggleMute();
          break;
      }
      handleActivity();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [volume, currentTime, youtubeId, duration]);

  /* ================= CONTROLS ================= */

  const beginAdBreak = (kind: AdBreakKind) => {
    playAttemptRef.current++;
    videoRef.current?.pause();
    adRef.current.active = true;
    setShowOverlay(false);
    setAdBreak({ kind, ads: pickAds(kind) });
  };
  useEffect(() => { adRef.current.begin = beginAdBreak; });
  const finishAdBreak = useCallback(() => {
    adRef.current.active = false;
    setAdBreak(null);
    const video = videoRef.current;
    if (!video) return;
    adRef.current.nextMid = video.currentTime + AD_MID_ROLL_SECONDS;
    requestMediaPlay(video);
  }, [requestMediaPlay]);

  const togglePlay = () => {
    if (adRef.current.active) return;
    const p = youtube.current;
    if (p) {
      if ([1, 3].includes(p.getPlayerState())) p.pauseVideo();
      else p.playVideo();
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      requestMediaPlay(video);
    } else {
      playAttemptRef.current++;
      video.pause();
    }
  };

  const seekTo = (time: number) => {
    if (adRef.current.active) return;
    if (youtube.current) {
      const target = Math.max(0, Math.min(duration, time));
      youtube.current.seekTo(target, true);
      setCurrentTime(target);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, Math.min(duration, time));
    setCurrentTime(video.currentTime);
    handleActivity();
  };

  const jump = (delta: number) => seekTo(currentTime + delta);

  const warmLanguage=useCallback((next:MovieLanguage)=>{
    const key=`${playbackKey}:${next}`,cached=languageURLs.current.get(key);
    if(cached&&cached.expires>Date.now())return Promise.resolve({url:cached.url,format:cached.format,variants:cached.variants,name:cached.name,quality:cached.quality,fallbacks:cached.fallbacks});
    const existing=languageWarm.current.get(key);if(existing)return existing;
    const controller=new AbortController();languagePreparationControllers.current.add(controller);
    const promise=(onPrepareLanguage?onPrepareLanguage(next,controller.signal):getStreamUrl(source,season,episode,next,controller.signal)).then(raw=>{
      const unpacked=unpackStream(raw);
      if(!unpacked)throw new Error(CONTENT_UNAVAILABLE_MESSAGE);
      if(!controller.signal.aborted)languageURLs.current.set(key,{url:unpacked.url,format:unpacked.format,variants:unpacked.variants,name:unpacked.name,quality:unpacked.quality,fallbacks:unpacked.fallbacks,expires:Date.now()+240_000});
      return unpacked;
    }).finally(()=>{languageWarm.current.delete(key);languagePreparationControllers.current.delete(controller);});
    languageWarm.current.set(key,promise);return promise;
  },[playbackKey,onPrepareLanguage,getStreamUrl,source,season,episode]);
  useEffect(()=>{switchController.current?.abort();setSwitchingLanguage(null);setLanguageError(null);const controllers=languagePreparationControllers.current,warming=languageWarm.current;return()=>{switchController.current?.abort();for(const controller of controllers)controller.abort();controllers.clear();warming.clear();};},[playbackKey]);
  const alternateAvailable=!audioOptions||audioOptions.some(o=>o.id===(language==="pt"?"en":"pt")&&o.available);
  useEffect(()=>{
    if(liveMode||!onPrepareLanguage||!playbackStarted||!alternateAvailable)return;
    const alternate=language==="pt"?"en":"pt";
    const timer=setTimeout(()=>{void warmLanguage(alternate).catch(()=>{});},showAudioMenu?0:episode===undefined?4000:12000);
    return()=>clearTimeout(timer);
  },[liveMode,onPrepareLanguage,playbackStarted,language,alternateAvailable,showAudioMenu,warmLanguage,episode]);
  const changeLanguage = async (next: MovieLanguage) => {
    if (next === language) {
      if (error && streamUrl) { setError(null); setStreamRevision((value) => value + 1); }
      setShowAudioMenu(false);return;
    }
    switchController.current?.abort();const controller=new AbortController();switchController.current=controller;
    const key=playbackKey;setSwitchingLanguage(next);setLanguageError(null);handleActivity();
    try{
      const resolved=await warmLanguage(next);
      if(controller.signal.aborted||requestedKeyRef.current!==key)return;
      languageURLs.current.set(`${key}:${next}`,{url:resolved.url,format:resolved.format,variants:resolved.variants,name:resolved.name,quality:resolved.quality,fallbacks:resolved.fallbacks,expires:Date.now()+240_000});
      // Read the position at commit, not when the user requested a slow source.
      resumeTimeRef.current=videoRef.current?.currentTime||currentTime;
      setLanguage(next);setShowAudioMenu(false);
    }catch(error){if(!controller.signal.aborted)setLanguageError(error instanceof Error?error.message:"Não foi possível preparar esta versão.");}
    finally{if(!controller.signal.aborted)setSwitchingLanguage(null);}
  };
  const languageOptions = audioOptions ?? [
    {id: "pt" as const, label: "Português (Dublado)", available: true},
    {id: "en" as const, label: "English (Legendado)", available: true},
  ];

  const changeVolume = (v: number) => {
    const video = videoRef.current;
    const clamped = Math.max(0, Math.min(1, v));
    if (youtube.current) {
      youtube.current.setVolume(Math.round(clamped * 100));
      if (clamped) youtube.current.unMute();
      else youtube.current.mute();
    } else if (video) {
      video.volume = clamped;
      video.muted = clamped === 0;
    } else return;
    setVolume(clamped);
    setIsMuted(clamped === 0);
  };

  const toggleMute = () => {
    if (youtube.current) {
      if (isMuted || !volume) changeVolume(volume || 0.6);
      else { youtube.current.mute(); setIsMuted(true); }
      return;
    }
    if (isMuted) {
      changeVolume(0.6);
      setIsMuted(false);
    } else {
      const video = videoRef.current;
      if (video) { video.volume = 0; video.muted = true; }
      setIsMuted(true);
    }
    handleActivity();
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> | void };
    const el = containerRef.current as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
    const inFullscreen = !!(document.fullscreenElement || d.webkitFullscreenElement);
    if (inFullscreen) {
      // Alguns navegadores não disparam "fullscreenchange" de forma confiável ao sair;
      // atualiza a interface na hora para o botão nunca parecer travado.
      setIsFullscreen(false);
      try {
        const exit = document.exitFullscreen?.bind(document) || d.webkitExitFullscreen?.bind(d);
        void exit?.()?.catch?.(() => {});
      } catch { /* a interface já refletiu a saída acima */ }
    } else {
      try {
        const request = el.requestFullscreen?.bind(el) || el.webkitRequestFullscreen?.bind(el);
        void request?.()?.catch?.(() => {});
      } catch { /* alguns navegadores não suportam tela cheia neste elemento */ }
    }
    handleActivity();
  };

  const formatTime = (t: number) => {
    if (!isFinite(t) || t < 0) return "0:00";
    const hours = Math.floor(t / 3600);
    const minutes = Math.floor((t % 3600) / 60);
    const seconds = Math.floor(t % 60);
    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  };

  useEffect(() => { if (showAudioMenu || showSubMenu || showQualityMenu) setShowSpeedMenu(false); }, [showAudioMenu, showSubMenu, showQualityMenu]);
  useEffect(() => { const v = videoRef.current; if (v && !youtubeId) v.playbackRate = rate; }, [rate, streamUrl, youtubeId]);
  const certLabel = (certification || "L").toUpperCase().replace(/^0$/, "L");
  const certName = certLabel === "L" ? "Livre" : /^\d+$/.test(certLabel) ? `${certLabel} anos` : certLabel;

  const remaining = duration - currentTime;
  const offerNext = !!nextEpisode && !!onNextEpisode && !watchingCredits && !showEpisodes && !adBreak && !error && !loading && playbackStarted && duration > NEXT_EPISODE_SECONDS * 2 && remaining > 0 && remaining <= NEXT_EPISODE_SECONDS;
  const closeEpisodes = () => { setShowEpisodes(false); handleActivity(); };

  const progressPercent = duration ? (currentTime / duration) * 100 : 0;
  const bufferedPercent = duration?Math.min(100,(currentTime+bufferedSeconds)/duration*100):0;

  /* ================= RENDER ================= */

  return (
    <div
      ref={containerRef}
      onFocusCapture={handleActivity}
      className={`mox-player ${youtubeId ? "mox-trailer" : ""} relative flex flex-col w-full h-full select-none bg-black overflow-hidden outline-none ${
        showOverlay ? "cursor-default" : "cursor-none"
      }`}
      tabIndex={0}
    >
      {/* VIDEO */}
      <div className="player-picture absolute inset-0 bg-black flex items-center justify-center">
        {youtubeId && !error && (
          <iframe ref={frameRef} title={`Trailer de ${contentTitle}`}
            src={`https://www.youtube.com/embed/${encodeURIComponent(youtubeId)}?controls=0&autoplay=0&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
        )}
        {youtubeId && !!coverUrl && !error && (
          <div className={`mox-trailer-cover${coverDismissed ? " is-off" : ""}`} aria-hidden="true" onClick={() => togglePlay()}>
            <img src={coverUrl} alt="" decoding="async" />
          </div>
        )}
        {streamUrl && (
          <video
            ref={videoRef}
            className="w-full h-full object-contain"
            style={{display: loading || error ? "none" : undefined}}
            preload="auto"
            playsInline
          />
        )}
        {!youtubeId && !loading && !error && !adBreak && captions.text && <div className="mox-caption-overlay" aria-hidden="true" style={{bottom: `calc(${captions.position}% + ${showOverlay ? 76 : 0}px)`,fontSize:`clamp(14px, ${2.3*captions.size/100}vw, ${42*captions.size/100}px)`}}><span>{captions.text}</span></div>}
        {!isPlaying && !loading && !error && !isBuffering && !autoplayBlocked && (!!streamUrl || !!youtubeId) && (
          <div className="mox-center-play" aria-hidden="true" onClick={(e) => { e.stopPropagation(); togglePlay(); }}>
            <svg className="mox-center-play-ring mox-ring-cw" viewBox="0 0 140 140" focusable="false"><circle cx="70" cy="70" r="56" /></svg>
            <svg className="mox-center-play-ring mox-ring-ccw" viewBox="0 0 140 140" focusable="false"><circle cx="70" cy="70" r="46" /></svg>
            <span className="mox-center-play-core"><Play fill="currentColor" strokeWidth={0} /></span>
          </div>
        )}
        {visibleError && <div role="alert" className="relative z-30 flex flex-col items-center gap-4">
          <AlertTriangle className="h-9 w-9 text-purple-300" aria-hidden="true" />
          <p className="max-w-md px-5 text-center text-base leading-relaxed text-white">{visibleError}</p>
          {preferFullHD && <p className="max-w-md px-5 text-center text-xs text-white/65">{playbackEngine==="native"?"Motor nativo do navegador":playbackEngine==="hls.js"?"Motor HLS.js":"Motor não iniciado"}{playbackDiagnostic?" · "+playbackDiagnostic:""}</p>}
          {onRetry && <button type="button" onClick={onRetry} className="action-primary">{preferFullHD?"Consultar nova fonte":"Tentar novamente"}</button>}
        </div>}
      </div>
      {!youtubeId && ((showSpinner&&!error)||(!!error&&!visibleError))&&<div role="status" aria-label="Carregando vídeo" className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-primary"/><span className="sr-only">Carregando vídeo</span></div>}

      {/* CENTER CLICK AREA */}
      {(streamUrl || youtubeId) && !error && (
        <div
          className="absolute inset-0 z-20"
          onMouseMove={youtubeId ? handleActivity : undefined}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest(".player-controls")) return;
            togglePlay();
          }}
        />
      )}

      {/* TOP OVERLAY */}
      <div
        className={`player-heading absolute top-0 left-0 right-0 z-30 pointer-events-none transition-opacity duration-500 ${
          showOverlay ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 60%, transparent 100%)",
        }}
      >
        <div className="premium-player-heading p-5 pb-16">
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-3">
              {/* Botão de voltar */}
              {!liveMode && (
                <button
                  onClick={onClose || (() => window.history.back())}
                  className="pointer-events-auto mr-2 p-1.5 rounded-md hover:bg-white/10 transition-colors"
                  data-dialog-close={youtubeId ? true : undefined}
                  aria-label={youtubeId ? "Fechar trailer" : "Voltar"}
                >
                  <ArrowLeft className="w-7 h-7 text-white drop-shadow-lg" />
                </button>
              )}
                  <div>
                    {liveMode && (
                      <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                        {channelNumber ? `Canal ${String(channelNumber).padStart(2, "0")} · Ao vivo` : "Ao vivo"}
                      </p>
                    )}
                    <h3 className="text-white text-2xl font-semibold tracking-tight leading-tight drop-shadow-lg">
                      {contentTitle}
                    </h3>
                    {credit && <p className="player-credit">{credit}</p>}
                    {year && (
                      <p className="text-white/60 text-lg mt-0.5 drop-shadow">
                        {year}
                      </p>
                    )}
                    {!liveMode&&season!==undefined&&episode!==undefined&&<p className="mt-1 text-sm text-white/70">T{season} Ep.{episode}</p>}
              </div>
            </div>
                {!liveMode && (!youtubeId || certification) && (
                  <div className="player-rating" role="img" aria-label={`Classificação indicativa: ${certName}`}>
                    <span className="player-rating-badge" data-rating={certLabel}>{certLabel}</span>
                    <span className="player-rating-text"><small>Classificação</small>{certName}</span>
                  </div>
                )}
          </div>
        </div>
      </div>

      {/* BOTTOM CONTROLS */}
      {(streamUrl || (youtubeId && !error)) && (
        <div
          className={`player-controls absolute bottom-0 left-0 right-0 z-30 transition-opacity duration-500 ${
            showOverlay || showEpisodes ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 60%, transparent 100%)",
          }}
        >
          <div className="premium-player-console px-5 pt-16 pb-5">
            {/* PROGRESS BAR */}
            {!liveMode && (
              <div className="premium-timeline mb-3 flex items-center gap-3 text-white/80 text-xs font-mono">
              <span className="min-w-[3rem] text-right">
                {formatTime(currentTime)}
              </span>
              <div
                className="group relative flex-1 h-[5px] rounded-full cursor-pointer hover:h-[8px] transition-all"
                role={youtubeId ? "slider" : undefined}
                aria-label={youtubeId ? "Posição do trailer" : undefined}
                aria-valuemin={youtubeId ? 0 : undefined}
                aria-valuemax={youtubeId ? duration : undefined}
                aria-valuenow={youtubeId ? currentTime : undefined}
                tabIndex={youtubeId ? 0 : undefined}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setHoverProgress(
                    ((e.clientX - rect.left) / rect.width) * 100
                  );
                }}
                onMouseLeave={() => setHoverProgress(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = (e.clientX - rect.left) / rect.width;
                  seekTo(ratio * duration);
                }}
              >
                <div className="absolute inset-0 rounded-full bg-white/10" /><div className="absolute left-0 top-0 h-full rounded-full bg-white/25" style={{width:`${bufferedPercent}%`}}/>
                {hoverProgress !== null && (
                  <div
                    className="absolute top-0 left-0 h-full rounded-full bg-white/10"
                    style={{ width: `${hoverProgress}%` }}
                  />
                )}
                {hoverProgress !== null && duration > 0 && <span className="player-scrub-tip" style={{ left: `${Math.min(97, Math.max(3, hoverProgress))}%` }}>{formatTime(hoverProgress / 100 * duration)}</span>}
                <div
                  className="absolute top-0 left-0 h-full rounded-full bg-purple-500 transition-[width] duration-100"
                  style={{ width: `${progressPercent}%` }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 -ml-1.5"
                  style={{ left: `${progressPercent}%` }}
                />
              </div>
              <span className="min-w-[3rem]">{formatTime(duration)}</span>
              </div>
            )}

            {/* CONTROL BUTTONS */}
            <div className="player-button-row premium-transport flex items-center justify-between">
              {/* CENTER: Playback */}
              <div className="flex items-center gap-5">
                {!liveMode && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    jump(-10);
                  }}
                  className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08] relative"
                  aria-label="Retroceder 10s"
                >
                  <RotateCcw className="w-6 h-6" />
                  <span className="absolute text-[9px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 mt-[1px]">
                    10
                  </span>
                </button>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  disabled={!!youtubeId && loading}
                  className="premium-play-toggle"
                  aria-label={isPlaying ? "Pausar" : "Reproduzir"}
                >
                  {isPlaying ? (
                    <Pause className="w-7 h-7" />
                  ) : (
                    <Play className="w-7 h-7 ml-0.5" />
                  )}
                </button>

                {!liveMode && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    jump(10);
                  }}
                  className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08] relative"
                  aria-label="Avançar 10s"
                >
                  <RotateCw className="w-6 h-6" />
                  <span className="absolute text-[9px] font-bold top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 mt-[1px]">
                    10
                  </span>
                </button>
                )}
              </div>

              {/* LEFT: Volume */}
              <div className="flex items-center gap-2 min-w-[140px]">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleMute();
                  }}
                  className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                  aria-label={isMuted ? "Ativar som" : "Silenciar"}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-5 h-5" />
                  ) : (
                    <Volume2 className="w-5 h-5" />
                  )}
                </button>
                <input
                  aria-label="Volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    e.stopPropagation();
                    changeVolume(Number(e.target.value));
                    handleActivity();
                  }}
                  onClick={(e) => e.stopPropagation()}
                  style={{ "--v": `${(isMuted ? 0 : volume) * 100}%` } as React.CSSProperties}
                  className="player-volume"
                />
              </div>

              {/* RIGHT: Audio, Subs, Fullscreen */}
              <div className="flex items-center gap-3 min-w-[140px] justify-end relative">
                {!liveMode && !youtubeId && (
                  <>
                {/* Episódios */}
                {nextEpisode && onNextEpisode && (
                  <div className="player-next">
                    <button onClick={(e) => { e.stopPropagation(); onNextEpisode(); }}
                      className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                      aria-label="Próximo episódio">
                      <SkipForward className="w-5 h-5" />
                    </button>
                    <div className="player-next-preview" aria-hidden="true">
                      {nextEpisode.still && <img src={posterUrl(nextEpisode.still, "w300")} alt="" loading="lazy" />}
                      <span><small>Próximo episódio</small><strong>T{nextEpisode.season} E{nextEpisode.episode} · {nextEpisode.name}</strong></span>
                    </div>
                  </div>
                )}
                {episodeGuide && (
                  <button onClick={(e) => { e.stopPropagation(); setShowEpisodes(true); setShowAudioMenu(false); setShowSubMenu(false); setShowQualityMenu(false); setShowSpeedMenu(false); }}
                    className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                    aria-label="Episódios" aria-haspopup="dialog">
                    <ListVideo className="w-5 h-5" />
                  </button>
                )}
                {/* Velocidade */}
                {!liveMode && !youtubeId && (
                <div className="relative">
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowSpeedMenu((v) => !v); setShowAudioMenu(false); setShowSubMenu(false); setShowQualityMenu(false); handleActivity(); }}
                    className="player-speed-btn text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                    aria-label="Velocidade de reprodução" aria-expanded={showSpeedMenu}
                  >{rate === 1 ? "1×" : `${rate}×`}</button>
                  {showSpeedMenu && (
                    <div className="player-settings-panel absolute bottom-full right-0 mb-2 min-w-[150px] bg-black/95 backdrop-blur-xl border border-white/10 rounded-lg py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)]" onClick={(e) => e.stopPropagation()} role="menu" aria-label="Velocidade">
                      <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1 px-4">Velocidade</p>
                      {[0.5, 0.75, 1, 1.25, 1.5, 2].map(r => (
                        <button key={r} role="menuitemradio" aria-checked={rate === r} onClick={() => { setRate(r); setShowSpeedMenu(false); }}
                          className={rate === r
                            ? "block w-full text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors"
                            : "block w-full text-left px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"}>
                          {rate === r ? "✓ " : ""}{r === 1 ? "Normal" : `${r}×`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                )}

                {/* Qualidade: sempre visível; mostra só as opções que o vídeo realmente tem. */}
                <div className="relative">
                  <button
                    onClick={(e) => { e.stopPropagation(); setShowQualityMenu((v) => !v); setShowAudioMenu(false); setShowSubMenu(false); handleActivity(); }}
                    className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                    aria-label="Qualidade do vídeo" aria-expanded={showQualityMenu}
                  >
                    <Settings2 className="w-5 h-5" />
                  </button>
                  {showQualityMenu && (
                    <div className="player-settings-panel mox-quality-panel absolute bottom-full right-0 mb-2 min-w-[190px] bg-black/95 backdrop-blur-xl border border-white/10 rounded-lg py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)]" onClick={(e) => e.stopPropagation()} role="menu" aria-label="Qualidade">
                      <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1 px-4">Qualidade</p>
                      {preferFullHD && sourceChoices.length>0 && <div className="max-h-52 overflow-y-auto mb-2 border-b border-white/10 pb-2"><p className="px-4 py-2 text-xs text-white/60">Fontes de reprodução</p>{sourceChoices.map((candidate,index)=><button key={candidate.url} type="button" role="menuitemradio" aria-checked={streamUrl===candidate.url} onClick={()=>{if(candidate.url!==streamUrl){resumeTimeRef.current=videoRef.current?.currentTime||currentTime;fallbacksRef.current=sourceChoices.filter(c=>c.url!==candidate.url);setError(null);setIsBuffering(true);setStreamUrl(candidate.url);setStreamFormat(candidate.format);setQualityVariants(candidate.variants??[]);setStreamRevision(v=>v+1);}setShowQualityMenu(false);}} className="block w-full text-left px-4 py-2 text-sm rounded-lg hover:bg-white/10" title={candidate.name}><span className={streamUrl===candidate.url?"text-purple-300 font-semibold":"text-white/80"}>{candidate.name||`Fonte ${index+1}`}</span><small className="block text-white/50">{candidate.quality?`${candidate.quality}p`:streamUrl===candidate.url&&videoHeight?`${videoHeight}p`:"Qualidade a verificar"}</small></button>)}</div>}
                      {preferFullHD ? <>
                        <button type="button" role="menuitemradio" aria-checked={chosenLevel===-1} onClick={()=>{const hls=hlsRef.current;if(hls){hls.currentLevel=-1;const preferred=preferredLevel(hlsLevels);hls.autoLevelCapping=preferred?.index??-1;}setChosenLevel(-1);setShowQualityMenu(false);}} className="flex w-full items-center justify-between gap-3 text-left px-4 py-2 text-sm rounded-lg hover:bg-white/10"><span className={chosenLevel===-1?"text-purple-300 font-semibold":""}>{chosenLevel===-1?"✓ ":""}Automática {videoHeight>0?`· ${videoHeight}p`:""}</span></button>
                        {playbackEngine==="native" && streamFormat==="hls" && <p className="px-4 py-2 text-xs text-white/60">Reprodução nativa: o navegador escolhe a qualidade das faixas HLS.</p>}
                        {qualityEntries(hlsLevels,videoHeight).map(entry=>entry.level?<button type="button" key={entry.height} role="menuitemradio" aria-checked={chosenLevel===entry.level.index} onClick={()=>{const hls=hlsRef.current;if(hls&&entry.level){hls.autoLevelCapping=-1;hls.currentLevel=entry.level.index;setChosenLevel(entry.level.index);}setShowQualityMenu(false);}} className="flex w-full items-center justify-between gap-3 text-left px-4 py-2 text-sm rounded-lg hover:bg-white/10"><span className={chosenLevel===entry.level.index?"text-purple-300 font-semibold":""}>{chosenLevel===entry.level.index?"✓ ":""}{entry.height}p</span><small className="text-white/55">{(entry.level.bitrate/1e6).toFixed(1)} Mbps</small></button>:<p key={entry.height} className="px-4 py-2 text-xs text-white/60">{entry.height}p · qualidade atual</p>)}
                      </> : hlsLevels.length > 1 ? [{ index: -1, label: chosenLevel === -1 && activeLevel >= 0 && hlsLevels[activeLevel] ? `Automática · ${levelLabel(hlsLevels[activeLevel])}` : "Automática", hint: "" },
                        ...[...hlsLevels].sort((a, b) => b.height - a.height).map(l => ({ index: l.index, label: levelLabel(l), hint: `${(l.bitrate / 1_000_000).toFixed(1)} Mbps` }))].map(option => (
                        <button key={option.index} role="menuitemradio" aria-checked={chosenLevel === option.index}
                          onClick={() => {
                            const hls = hlsRef.current; if (!hls) return;
                            hls.currentLevel = option.index; setChosenLevel(option.index); setShowQualityMenu(false);
                            try { if (option.index < 0) localStorage.removeItem("mox.player.quality"); else localStorage.setItem("mox.player.quality", String(hlsLevels[option.index].height)); } catch { /* storage blocked */ }
                          }}
                          className={chosenLevel === option.index
                            ? "flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors"
                            : "flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"}>
                          <span>{chosenLevel === option.index ? "✓ " : ""}{option.label}</span>
                          {option.hint && <span className="text-[11px] font-normal text-white/40">{option.hint}</span>}
                        </button>
                      )) : qualityVariants.length > 1 ? qualityVariants.map(variant => {
                        const active = streamUrl === variant.url;
                        return (
                          <button key={variant.url} role="menuitemradio" aria-checked={active}
                            onClick={() => {
                              if (!active) {
                                resumeTimeRef.current = videoRef.current?.currentTime || currentTime;
                                setStreamUrl(variant.url);
                                if (variant.format) setStreamFormat(variant.format);
                                setStreamRevision((v) => v + 1);
                              }
                              setShowQualityMenu(false);
                            }}
                            className={active
                              ? "flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors"
                              : "flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"}>
                            <span>{active ? "✓ " : ""}{variant.quality}</span>
                            {variant.format && <span className="text-[11px] font-normal uppercase text-white/40">{variant.format}</span>}
                          </button>
                        );
                      }) : (
                        <button role="menuitemradio" aria-checked={true} onClick={() => setShowQualityMenu(false)}
                          className="flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors">
                          <span>✓ {videoHeight ? `${videoHeight}p` : "Automática"}</span>
                          <span className="text-[11px] font-normal text-white/40">Única disponível</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Audio Track */}
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowAudioMenu((v) => !v);
                      setShowSubMenu(false);
                      setShowQualityMenu(false);
                      handleActivity();
                    }}
                    className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                    aria-label="Faixa de áudio"
                  >
                    <Languages className="w-5 h-5" />
                  </button>
                  {showAudioMenu && (
                    <div
                      className="player-settings-panel absolute bottom-full right-0 mb-2 min-w-[160px] bg-black/95 backdrop-blur-xl border border-white/10 rounded-lg py-1.5 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <p className="text-[10px] text-white/40 uppercase tracking-wider mb-1 px-4">
                        Áudio
                      </p>
                      {switchingLanguage&&<p role="status" className="px-4 pb-3 text-xs leading-5 text-purple-200/75">Preparando a outra versão. O vídeo atual continua tocando.</p>}
                      {languageError&&<p role="alert" className="px-4 pb-3 text-xs leading-5 text-amber-200/80">{languageError}</p>}
                      {hlsAudio.length > 1 && hlsAudio.map(track => (
                        <button key={`hls-${track.id}`} role="menuitemradio" aria-checked={hlsAudioId === track.id}
                          onClick={() => { const hls = hlsRef.current; if (hls) { hls.audioTrack = track.id; setHlsAudioId(track.id); } setShowAudioMenu(false); }}
                          className={hlsAudioId === track.id
                            ? "block w-full text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors"
                            : "block w-full text-left px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"}>
                          {hlsAudioId === track.id ? "✓ " : ""}{track.label}
                        </button>
                      ))}
                      {languageOptions.map((option) => (
                        <button key={option.id} disabled={!option.available || loading || switchingLanguage!==null}
                          onClick={() => changeLanguage(option.id)}
                          aria-pressed={language === option.id}
                          title={option.available ? option.label : "Versão indisponível na origem"}
                          className={language === option.id
                            ? "block w-full text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors"
                            : "block w-full text-left px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] hover:text-white transition-colors"}>
                          {switchingLanguage===option.id?<Loader2 className="inline mr-2 h-3 w-3 animate-spin"/>:language === option.id ? "✓ " : ""}{option.label}{!option.available ? " · Indisponível" : ""}
                        </button>
                      ))}
                      {!languageOptions.length && hlsAudio.length < 2 && (
                        <button role="menuitemradio" aria-checked={true} onClick={() => setShowAudioMenu(false)}
                          className="flex w-full items-center justify-between gap-4 text-left px-4 py-2 text-sm text-purple-400 font-semibold hover:bg-white/[0.08] transition-colors">
                          <span>✓ Original</span>
                          <span className="text-[11px] font-normal text-white/40">Única disponível</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Subtitles */}
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSubMenu((v) => !v);
                      setShowAudioMenu(false);
                      setShowQualityMenu(false);
                      handleActivity();
                    }}
                    className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                    aria-label="Legendas" aria-expanded={showSubMenu}
                  >
                    <Subtitles className="w-5 h-5" />
                  </button>
                  {showSubMenu && (
                    <SubtitlePanel controls={captions} available={!!subtitleId}/>
                  )}
                </div>
                  </>
                )}

                {/* Fullscreen */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFullscreen();
                  }}
                  className="text-white/70 hover:text-white transition-all duration-200 p-1.5 rounded-md hover:bg-white/[0.08]"
                  aria-label={
                    isFullscreen ? "Sair da tela cheia" : "Tela cheia"
                  }
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-5 h-5" />
                  ) : (
                    <Maximize2 className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {offerNext && nextEpisode && (
        <section className="player-up-next" aria-label="Próximo episódio">
          <p>Próximo episódio em {Math.max(1, Math.ceil(remaining / rate))} s</p>
          <strong>T{nextEpisode.season} E{nextEpisode.episode} · {nextEpisode.name}</strong>
          <div>
            <button type="button" className="is-primary" onClick={onNextEpisode}><Play size={16} fill="currentColor" aria-hidden="true" /> Assistir agora</button>
            <button type="button" onClick={() => setCreditsKey(playbackKey)}>Ver créditos</button>
          </div>
        </section>
      )}
      {showEpisodes && episodeGuide && (
        <>
          <div className="absolute inset-0 z-40 bg-black/25" onClick={closeEpisodes} />
          <EpisodePanel {...episodeGuide} onClose={closeEpisodes} onSelect={(s, e) => { closeEpisodes(); if (s !== season || e !== episode) episodeGuide.onSelect?.(s, e); }} />
        </>
      )}
      {adBreak&&<AdBreak key={adBreak.kind+adBreak.ads.map(a=>a.id).join()} kind={adBreak.kind} ads={adBreak.ads} title={contentTitle} onDone={finishAdBreak}/>}
      {autoplayBlocked&&!loading&&!error&&<button type="button" onClick={()=>{if(videoRef.current)requestMediaPlay(videoRef.current);}} className="absolute inset-0 z-30 flex items-center justify-center gap-3 bg-black/40 text-white"><Play className="h-8 w-8"/>Toque para continuar</button>}
    </div>
  );
}
