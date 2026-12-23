import { SkeletonCards } from "./CatalogSkeleton";
import { useRef } from "react";
import { pageHomeShelf, revealHomeShelfCard } from "@/lib/home-shelf";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MediaItem } from "@/lib/tmdb";
import MediaCard from "./MediaCard";
import { Link } from 'react-router-dom';

export default function ContentRow({ title, items, mediaType, isLoading, showSeasons = false, browseHref, onRequestMore, loadingMore = false }: { title: string; items: MediaItem[]; mediaType: string; isLoading?: boolean; showSeasons?:boolean; browseHref?:string; onRequestMore?:()=>void; loadingMore?:boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  if (!isLoading && !items.length) return null;
  const requestAtEnd=()=>{
    const track=ref.current;
    if (onRequestMore && track && track.scrollWidth-track.scrollLeft-track.clientWidth <= Math.max(30, (track.firstElementChild?.getBoundingClientRect().width || 160) * .6)) onRequestMore();
  };
  const arrows=<div className="row-arrows"><button aria-label={`Anteriores: ${title}`} disabled={!!isLoading} onClick={() => pageHomeShelf(ref.current, -1, 700)}><ChevronLeft size={18} /></button><button aria-label={`Próximos: ${title}`} disabled={!!isLoading} onClick={() => { requestAtEnd(); pageHomeShelf(ref.current, 1, 700); }}><ChevronRight size={18} /></button></div>;
  return <section className="catalog-section">
    <div className="section-heading"><h2 tabIndex={-1} data-section-heading>{title}<span className="heading-dot">.</span></h2>{browseHref?<div className="category-row-controls"><Link to={browseHref} className="category-link" aria-label={`Ver todos: ${title}`}>Ver todos <ChevronRight size={16}/></Link>{arrows}</div>:arrows}</div>
    <div ref={ref} className="catalog-track scrollbar-hide" data-home-shelf aria-busy={!!isLoading || loadingMore} onScroll={onRequestMore ? requestAtEnd : undefined} onFocusCapture={e => { revealHomeShelfCard(e.target); if (onRequestMore && e.target.closest(".media-card") === ref.current?.lastElementChild) onRequestMore(); }}>{isLoading ? <><span className="sr-only" role="status">Carregando títulos</span><SkeletonCards /></> : items.filter(i => i.poster_path).map(item => <MediaCard key={`${item.media_type}-${item.id}`} item={item} type={item.media_type === "movie" || (!item.media_type && (mediaType === "filme" || Boolean(item.release_date))) ? "movie" : "tv"} showSeasons={showSeasons} />)}</div>
  </section>;
}
