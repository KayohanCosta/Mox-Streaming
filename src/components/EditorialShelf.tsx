import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SkeletonBlock } from './CatalogSkeleton';
import MediaCard from './MediaCard';
import { pageHomeShelf, revealHomeShelfCard } from '@/lib/home-shelf';
import { homeMediaKey } from '@/lib/home-catalog-order';
import type { MediaItem } from '@/lib/tmdb';

export default function EditorialShelf({ items, isLoading }: { items: MediaItem[]; isLoading?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const titles = items.filter(item => item.backdrop_path).slice(0, 10);
  if (!isLoading && !titles.length) return null;
  return <section className="catalog-section editorial-shelf" aria-label="Em alta">
    <div className="section-heading"><h2>Em alta<span className="heading-dot">.</span></h2>
      <div className="row-arrows">
        <button type="button" aria-label="Anteriores: Em alta" disabled={!!isLoading} onClick={() => pageHomeShelf(ref.current, -1)}><ChevronLeft size={18}/></button>
        <button type="button" aria-label="Próximos: Em alta" disabled={!!isLoading} onClick={() => pageHomeShelf(ref.current, 1)}><ChevronRight size={18}/></button>
      </div>
    </div>
    <div ref={ref} className="editorial-grid editorial-rail scrollbar-hide" data-home-shelf aria-busy={!!isLoading} onFocusCapture={event => revealHomeShelfCard(event.target)}>
      {isLoading ? Array.from({length:4}, (_, index) => <div className="editorial-skeleton horizontal-placeholder" key={index} aria-hidden="true"><SkeletonBlock/></div>)
        : titles.map(item => <MediaCard key={homeMediaKey(item)} item={item} type={item.media_type === 'movie' || (!item.media_type && item.release_date) ? 'movie' : 'tv'} variant="horizontal"/>)}
    </div>
  </section>;
}
