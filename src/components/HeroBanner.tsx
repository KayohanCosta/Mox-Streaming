import { useTitleSynopsis } from "@/hooks/useTitleSynopsis";
import { SkeletonBlock, SkeletonCopy } from "./CatalogSkeleton";
import CatalogImage from "./CatalogImage";
import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { isTVMode } from "@/lib/tv-navigation";
import { ArrowUpRight, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { MediaItem, fetchTitleLogo, getTitle, getRating, getYear, backdropUrl } from "@/lib/tmdb";

const slideKey = (item: MediaItem) => `${item.media_type || (item.release_date ? "movie" : "tv")}-${item.id}`;
const twoDigits = (n: number) => String(n).padStart(2, "0");

function ActiveLogo({ item, next }: { item: MediaItem; next?: MediaItem }) {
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
      // Warm the existing TMDB cache without mounting a second logo.
      if (next) void fetchTitleLogo(next).catch(() => null);
    }
    void loadLogo();
    desktop.addEventListener?.("change", loadLogo);
    return () => {
      disposed = true;
      desktop.removeEventListener?.("change", loadLogo);
    };
  }, [item, next]);

  if (!src) return null;
  return (
    <img className={`hero-title-logo${ready ? " is-ready" : ""}`}
      src={src} alt="" decoding="async"
      onLoad={() => setReady(true)} onError={() => setSrc(null)} />
  );
}

export default function HeroBanner({ items, isLoading }: { items: MediaItem[]; isLoading?: boolean }) {
  const [current, setCurrent] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const slides = useMemo(() => items.slice(0, 5), [items]);
  const active = current % (slides.length || 1);
  const activeItem = slides[active];
  const { synopsis } = useTitleSynopsis(activeItem, activeItem?.media_type === "movie" || activeItem?.release_date ? "movie" : "tv");
  useEffect(() => {
    if (paused || slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setCurrent(n => (n + 1) % slides.length), 9000);
    return () => clearTimeout(timer);
  }, [paused, slides.length, active]);
  if (isLoading) return <section className="cinema-hero hero-skeleton" aria-label="Carregando destaques" aria-busy="true"><SkeletonBlock className="hero-skeleton-art" /><SkeletonCopy className="hero-skeleton-copy" /><span className="sr-only" role="status">Carregando destaques</span></section>;
  if(!slides.length)return <section className="cinema-hero hero-empty"><span className="eyebrow">SEU UNIVERSO DE HISTÓRIAS</span><h1>Encontre sua próxima história.</h1><p>Explore o catálogo e escolha seu próximo play.</p><Link to="/category/movies" className="action-primary">Explorar filmes <ArrowUpRight size={17}/></Link></section>;
  const item = slides[active];
  const type = item.media_type === "movie" || item.release_date ? "movie" : "tv";
  const href = `/details/${type}/${item.id}`;
  return <section className="cinema-hero" aria-label="Destaques" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocusCapture={() => setFocused(true)} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}>
    <div className="hero-visual" aria-hidden="true">
      {item.backdrop_path && <CatalogImage key={slideKey(item)} className="hero-backdrop" src={backdropUrl(item.backdrop_path, isTVMode() ? "w1280" : "original")} alt="" loading="eager" width={1280} height={720} />}
      <div className="hero-scrim" />
    </div>
    <div className="hero-copy" key={`copy-${slideKey(item)}`}>
      <span className="eyebrow hero-eyebrow"><span className="brand-spark" /> Em destaque</span>
      <h1>{getTitle(item)}</h1>
      <div className="hero-metadata"><span className="hero-score"><Star size={14} fill="currentColor" /> {getRating(item)}%</span><span>{getYear(item)}</span><span>{type === "movie" ? "Filme" : "Série"}</span></div>
      {synopsis && <p lang={synopsis.language === "und" ? undefined : synopsis.language}>{synopsis.text}</p>}
      <div className="hero-actions"><Link className="action-primary" to={href}>Ver detalhes <ArrowUpRight size={18} /></Link></div>
    </div>
    <div className="hero-bottom">
      {slides.length > 1 && (
        <div className="hero-pagination" role="group" aria-label="Navegar pelos destaques">
          <ActiveLogo key={slideKey(item)} item={item} next={slides[(active + 1) % slides.length]} />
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
                onClick={() => setCurrent(index)} />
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
