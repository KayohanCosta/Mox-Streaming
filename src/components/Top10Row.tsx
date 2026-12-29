import { SkeletonBlock } from "./CatalogSkeleton";
import { useEffect, useRef } from "react";
import { pageHomeShelf, revealHomeShelfCard } from "@/lib/home-shelf";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { MediaItem } from "@/lib/tmdb";
import MediaCard from "./MediaCard";

export default function Top10Row({ items, isLoading }: { items: MediaItem[]; isLoading?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = ref.current;
    if (!track || isLoading) return;
    let frame = 0;
    const update = () => {
      const viewport = track.getBoundingClientRect();
      track.querySelectorAll<HTMLElement>(".ranked-card").forEach(card => {
        const number = card.querySelector(".rank-badge")?.getBoundingClientRect();
        const poster = card.querySelector(".media-card-art")?.getBoundingClientRect();
        if (!number || !poster) return;
        const overlap = Math.min(poster.right, viewport.right) - Math.max(poster.left, viewport.left);
        const clipped = overlap < 12 || number.left < viewport.left - 1 || number.right > viewport.right + 1;
        if (clipped) card.setAttribute("data-rank-clipped", ""); else card.removeAttribute("data-rank-clipped");
      });
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    schedule();
    track.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); track.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); };
  }, [items, isLoading]);
  if (!isLoading && !items.length) return null;
  return <section className="catalog-section top-ten">
    <div className="section-heading"><h2>{isLoading || items.length >= 10 ? "Os 10 mais populares" : "Mais populares"}<span className="heading-dot">.</span></h2>
      <div className="row-arrows"><button aria-label="Títulos populares anteriores" disabled={!!isLoading} onClick={() => pageHomeShelf(ref.current, -1)}><ChevronLeft size={18} /></button><button aria-label="Próximos títulos populares" disabled={!!isLoading} onClick={() => pageHomeShelf(ref.current, 1)}><ChevronRight size={18} /></button></div>
    </div>
    <div ref={ref} className="catalog-track top-ten-track scrollbar-hide" data-home-shelf aria-busy={!!isLoading} onFocusCapture={e => revealHomeShelfCard(e.target)}>
      {isLoading ? <><span className="sr-only" role="status">Carregando títulos</span>{Array.from({ length: 6 }, (_, index) => <div className="ranked-placeholder" aria-hidden="true" key={index}><SkeletonBlock className="rank-placeholder-number"/><SkeletonBlock className="rank-placeholder-poster"/></div>)}</>
        : items.filter(item => item.media_type !== "person").slice(0, 10).map((item, index) => {
          const type = item.media_type || (item.release_date ? "movie" : "tv");
          const key = `${type}-${item.id}`;
          return <MediaCard key={key} item={item} type={type} rank={index + 1} />;
        })}
    </div>
  </section>;
}
