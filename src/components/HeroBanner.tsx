import { useTitleSynopsis } from "@/hooks/useTitleSynopsis";
import { SkeletonBlock, SkeletonCopy } from "./CatalogSkeleton";
import CatalogImage from "./CatalogImage";
import { useState, useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { MediaItem, fetchTitleLogo, getTitle, getRating, getYear, backdropUrl, tmdbSrcSet } from "@/lib/tmdb";

const slideKey = (item: MediaItem) => `${item.media_type || (item.release_date ? "movie" : "tv")}-${item.id}`;
const twoDigits = (n: number) => String(n).padStart(2, "0");
const SLIDE_DURATION = 9000;
const isHarryPotter = (item: MediaItem) => [item.title, item.name, item.original_title, item.original_name]
  .some(title => /^harry potter$/i.test(title?.trim() || ""));

function ActiveLogo({ item }: { item: MediaItem }) {
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1001px)");
    let disposed = false;
    async function loadLogo() {
      if (!desktop.matches || disposed) return;
      const current = await fetchTitleLogo(item).catch(() => null);
      if (disposed || !desktop.matches) return;
      setSrc(current);
    }
    void loadLogo();
    desktop.addEventListener?.("change", loadLogo);
    return () => {
      disposed = true;
      desktop.removeEventListener?.("change", loadLogo);
    };
  }, [item]);

  if (!src) return null;
  return (
    <img className={`hero-title-logo${ready ? " is-ready" : ""}`}
      src={src} alt="" decoding="async"
      onLoad={() => setReady(true)} onError={() => setSrc(null)} />
  );
}

export default function HeroBanner({ items, isLoading }: { items: MediaItem[]; isLoading?: boolean }) {
  const [current, setCurrent] = useState(0);
  const [readyBackdrop, setReadyBackdrop] = useState<string>();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const slides = useMemo(() => items.slice(0, 5), [items]);
  const active = current % (slides.length || 1);
  const activeItem = slides[active];
  const activeKey = activeItem ? slideKey(activeItem) : "";
  const clock = useRef({ key: "", remaining: SLIDE_DURATION });
  const { synopsis } = useTitleSynopsis(activeItem, activeItem?.media_type === "movie" || activeItem?.release_date ? "movie" : "tv");
  useEffect(() => {
    if (clock.current.key !== activeKey) clock.current = { key: activeKey, remaining: SLIDE_DURATION };
    if (isLoading || paused || slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const started = Date.now();
    const state = clock.current;
    const timer = setTimeout(() => setCurrent(n => (n + 1) % slides.length), state.remaining);
    return () => {
      clearTimeout(timer);
      state.remaining = Math.max(0, state.remaining - (Date.now() - started));
    };
  }, [paused, slides.length, activeKey, isLoading]);
  if (isLoading) return <section className="cinema-hero hero-skeleton" aria-label="Carregando destaques" aria-busy="true"><SkeletonBlock className="hero-skeleton-art" /><SkeletonCopy className="hero-skeleton-copy" /><span className="sr-only" role="status">Carregando destaques</span></section>;
  if(!slides.length)return <section className="cinema-hero hero-empty"><span className="eyebrow">SEU UNIVERSO DE HISTÓRIAS</span><h1>Encontre sua próxima história.</h1><p>Explore o catálogo e escolha seu próximo play.</p><Link to="/category/movies" className="action-primary">Explorar filmes <ArrowUpRight size={17}/></Link></section>;
  const item = slides[active];
  const type = item.media_type === "movie" || item.release_date ? "movie" : "tv";
  const href = `/details/${type}/${item.id}`;
  return <section className={`cinema-hero${isHarryPotter(item) ? " hero-harry-potter" : ""}${getTitle(item).length >= 32 ? " hero-long-title" : ""}${paused ? " hero-paused" : ""}`} aria-label="Destaques" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}>
    <div className="hero-visual" aria-hidden="true">
      {item.backdrop_path && <CatalogImage key={slideKey(item)} className="hero-backdrop" src={backdropUrl(item.backdrop_path, "w1280")} srcSet={tmdbSrcSet(backdropUrl(item.backdrop_path, "w1280"), [780,1280])} sizes="(max-width: 700px) 100vw, 94vw" alt="" priority loading="eager" width={1280} height={720} onLoad={() => setReadyBackdrop(slideKey(item))} />}
      <div className="hero-scrim" />
    </div>
    <div className="hero-copy" key={`copy-${slideKey(item)}`}>
      <span className="eyebrow hero-eyebrow"><span className="brand-spark" /> Em destaque</span>
      <h1>{getTitle(item)}</h1>
      <div className="hero-metadata"><span className="hero-score"><Star size={14} fill="currentColor" /> {getRating(item)}%</span><span>{getYear(item)}</span><span>{type === "movie" ? "Filme" : "Série"}</span></div>
      {synopsis && <p lang={synopsis.language === "und" ? undefined : synopsis.language}>{synopsis.text}</p>}
      <div className="hero-actions"><Link className="action-primary" to={href}>Descobrir agora <ArrowUpRight size={18} /></Link></div>
    </div>
    <div className="hero-bottom">
      {slides.length > 1 && (
        <div className="hero-pagination" role="group" aria-label="Navegar pelos destaques">
          {readyBackdrop === slideKey(item) && <ActiveLogo key={slideKey(item)} item={item} />}
          <button type="button" aria-label="Destaque anterior"
            onClick={() => setCurrent((active + slides.length - 1) % slides.length)}>
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <span className="hero-count" aria-hidden="true">
            {twoDigits(active + 1)}<small>/ {twoDigits(slides.length)}</small>
          </span>
          <div className="hero-dots">
            {slides.map((slide, index) => (
              <button key={slideKey(slide)} type="button"
                aria-label={`Destaque ${index + 1} de ${slides.length}: ${getTitle(slide)}`}
                aria-current={index === active ? "true" : undefined}
                onClick={() => setCurrent(index)}><span className="hero-dot-track" aria-hidden="true">{index === active && <span key={activeKey} className="hero-dot-fill" />}</span></button>
            ))}
          </div>
          <button type="button" aria-label="Próximo destaque"
            onClick={() => setCurrent((active + 1) % slides.length)}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  </section>;
}
