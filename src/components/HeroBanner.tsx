import { useTitleSynopsis } from "@/hooks/useTitleSynopsis";
import { SkeletonBlock, SkeletonCopy } from "./CatalogSkeleton";
import CatalogImage from "./CatalogImage";
import HeroPreview from "./HeroPreview";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight, Star, Volume2, VolumeX } from "lucide-react";
import { MediaItem, type MediaDetails, fetchTitleLogo, fetchCertification, fetchDetails, getTitle, getRating, getYear, backdropUrl, tmdbSrcSet } from "@/lib/tmdb";

const slideKey = (item: MediaItem) => `${item.media_type || (item.release_date ? "movie" : "tv")}-${item.id}`;
export const HERO_SLIDE_DURATION = 18000;
const isHarryPotter = (item: MediaItem) => [item.title, item.name, item.original_title, item.original_name]
  .some(title => /^harry potter$/i.test(title?.trim() || ""));

export function nextEpisodeLabel(episode: { air_date?: string; episode_number?: number } | null | undefined, now = new Date()) {
  const date = episode?.air_date;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(now);
  if (date < today) return null;
  const parsed = new Date(date + "T12:00:00-03:00");
  if (!Number.isFinite(parsed.getTime())) return null;
  const formatted = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(parsed);
  return `Próximo episódio: ${formatted}`;
}

function ActiveTitle({ item, load }: { item: MediaItem; load: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!load) return;
    let disposed = false;
    void fetchTitleLogo(item).then(value => { if (!disposed) setSrc(value?.replace('/w300/', '/w500/') ?? null); }).catch(() => {});
    return () => { disposed = true; };
  }, [item, load]);
  const harry = isHarryPotter(item);
  return <h1 className={`hero-heading${ready ? " has-wordmark" : ""}${harry && src?.includes("rDBttAL7CXOwkQ52hpW6OdGOuTu.png") ? " hero-wordmark-hp-asset" : ""}`}>
    <span className={ready ? "sr-only" : undefined}>{getTitle(item)}</span>
    {src && <img className={`hero-title-logo hero-wordmark${ready ? " is-ready" : ""}`} src={src} alt="" decoding="async" onLoad={() => setReady(true)} onError={() => { setSrc(null); setReady(false); }}/>}
  </h1>;
}

function HeroMetadata({ item, type }: { item: MediaItem; type: "movie" | "tv" }) {
  const [rating, setRating] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void fetchCertification(item.id, type).then(value => { if (active) setRating(value); }).catch(() => {});
    if (type === "tv") void fetchDetails(item.id, type).then(data => {
      const details = data as MediaDetails & { next_episode_to_air?: { air_date?: string; episode_number?: number } | null };
      if (active) setNext(nextEpisodeLabel(details.next_episode_to_air));
    }).catch(() => {});
    return () => { active = false; };
  }, [item.id, type]);
  const certification = rating?.trim().toUpperCase();
  return <>
    {next && <div className="hero-episode-date">{next}</div>}
    <div className="hero-metadata"><span className="hero-score"><Star size={14} fill="currentColor" /> {getRating(item)}%</span>
      {getYear(item) && <span>{getYear(item)}</span>}<span>{type === "movie" ? "Filme" : "Série"}</span>
      {certification && /^(L|10|12|14|16|18)$/.test(certification) && <span className="hero-age" aria-label={`Classificação indicativa: ${certification === "L" ? "Livre" : certification + " anos"}`}>{certification}</span>}
    </div>
  </>;
}

export default function HeroBanner({ items, isLoading }: { items: MediaItem[]; isLoading?: boolean }) {
  const [current, setCurrent] = useState(0);
  const [readyBackdrop, setReadyBackdrop] = useState<string>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [previewAvailable, setPreviewAvailable] = useState(false);
  const reportPreview = useCallback((available: boolean) => setPreviewAvailable(available), []);
  const paused = hovered || focused;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const slides = useMemo(() => items.slice(0, 5), [items]);
  const active = current % (slides.length || 1);
  const activeItem = slides[active];
  const activeKey = activeItem ? slideKey(activeItem) : "";
  const clock = useRef({ key: "", remaining: HERO_SLIDE_DURATION });
  const { synopsis } = useTitleSynopsis(activeItem, activeItem?.media_type === "movie" || activeItem?.release_date ? "movie" : "tv");
  useEffect(() => {
    if (clock.current.key !== activeKey) clock.current = { key: activeKey, remaining: HERO_SLIDE_DURATION };
    if (isLoading || paused || slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const started = Date.now();
    const state = clock.current;
    const timer = setTimeout(() => setCurrent(n => (n + 1) % slides.length), state.remaining);
    return () => {
      clearTimeout(timer);
      state.remaining = Math.max(0, state.remaining - (Date.now() - started));
    };
  }, [paused, slides.length, activeKey, isLoading]);
  if (isLoading) return <section className="cinema-hero cinematic-preview-hero hero-skeleton" aria-label="Carregando destaques" aria-busy="true"><SkeletonBlock className="hero-skeleton-art" /><SkeletonCopy className="hero-skeleton-copy" /><span className="sr-only" role="status">Carregando destaques</span></section>;
  if (!slides.length) return <section className="cinema-hero hero-empty"><span className="eyebrow">SEU UNIVERSO DE HISTÓRIAS</span><h1>Encontre sua próxima história.</h1><p>Explore o catálogo e escolha seu próximo play.</p><Link to="/category/movies" className="action-primary">Explorar filmes <ArrowUpRight size={17}/></Link></section>;
  const item = slides[active];
  const harry = isHarryPotter(item);
  const type = item.media_type === "movie" || item.release_date ? "movie" : "tv";
  const href = `/details/${type}/${item.id}`;
  return <section className={`cinema-hero cinematic-preview-hero${harry ? " hero-harry-potter" : ""}${getTitle(item).length >= 32 ? " hero-long-title" : ""}${paused ? " hero-paused" : ""}`} aria-label="Destaques"
    onTouchStart={e => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
    onTouchEnd={e => {
      const start = touch.current; touch.current = null;
      if (!start || slides.length < 2) return;
      const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) setCurrent((active + (dx < 0 ? 1 : slides.length - 1)) % slides.length);
    }}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}>
    <div className="hero-visual">
      {item.backdrop_path && <CatalogImage key={activeKey} className="hero-backdrop" src={backdropUrl(item.backdrop_path, "w1280")} srcSet={tmdbSrcSet(backdropUrl(item.backdrop_path, "w1280"), [780,1280])} sizes="(max-width: 700px) 100vw, 94vw" alt="" priority loading="eager" width={1280} height={720} onLoad={() => setReadyBackdrop(activeKey)} />}
      {harry && <HeroPreview key={`preview-${activeKey}`} item={item} type={type} muted={muted} onAvailable={reportPreview}/>}
      <div className="hero-scrim" aria-hidden="true" />
    </div>
    <div className="hero-copy" key={`copy-${activeKey}`}>
      <span className="eyebrow hero-eyebrow"><span className="brand-spark" /> Em destaque</span>
      <ActiveTitle item={item} load={readyBackdrop === activeKey || !item.backdrop_path}/>
      <HeroMetadata item={item} type={type}/>
      {synopsis && <p lang={synopsis.language === "und" ? undefined : synopsis.language}>{synopsis.text}</p>}
      <div className="hero-actions"><Link className="action-primary" to={href}>Ver detalhes <ArrowUpRight size={18} /></Link></div>
    </div>
    {slides.length > 1 && <>
      <button className="hero-side-arrow hero-previous" type="button" aria-label="Destaque anterior" onClick={() => setCurrent((active + slides.length - 1) % slides.length)}><ChevronLeft size={24}/></button>
      <button className="hero-side-arrow hero-next" type="button" aria-label="Próximo destaque" onClick={() => setCurrent((active + 1) % slides.length)}><ChevronRight size={24}/></button>
      <div className="hero-bottom"><div className="hero-progress" role="group" aria-label="Navegar pelos destaques">
        {slides.map((slide, index) => <button key={slideKey(slide)} type="button" aria-label={`Destaque ${index + 1} de ${slides.length}: ${getTitle(slide)}`} aria-current={index === active ? "true" : undefined} onClick={() => setCurrent(index)}><span className="hero-dot-track" aria-hidden="true">{index === active && <svg key={activeKey} className="hero-dot-ring" viewBox="0 0 24 24"><circle className="hero-dot-ring-track" cx="12" cy="12" r="9"/><circle className="hero-dot-fill" cx="12" cy="12" r="9" pathLength="100"/></svg>}</span></button>)}
      </div></div>
    </>}
    {harry && previewAvailable && <button type="button" className="hero-mute" aria-label={muted ? "Ativar som da prévia" : "Silenciar prévia"} aria-pressed={!muted} onClick={() => setMuted(value => !value)}>{muted ? <VolumeX size={20}/> : <Volume2 size={20}/>}</button>}
  </section>;
}
