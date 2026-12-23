/** Decorative skeletons; the containing collection announces its loading state. */
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <span className={`mox-skeleton ${className}`} aria-hidden="true" />;
}

export function PosterSkeleton() {
  return <div className="poster-skeleton" aria-hidden="true">
    <SkeletonBlock className="skeleton-poster-art" />
  </div>;
}

export function SkeletonCards({ count = 8 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => <PosterSkeleton key={i} />)}</>;
}

export function SkeletonCopy({ className = "" }: { className?: string }) {
  return <div className={`loading-copy ${className}`} aria-hidden="true">
    <SkeletonBlock className="loading-kicker" />
    <SkeletonBlock className="loading-title" />
    <SkeletonBlock className="loading-meta" />
    <SkeletonBlock className="loading-description" />
    <SkeletonBlock className="loading-description" />
    <SkeletonBlock className="loading-action" />
  </div>;
}

export function EpisodeSkeletons() {
  return <>{Array.from({ length: 4 }, (_, i) => <div className="detail-episode-card episode-skeleton" key={i} aria-hidden="true">
    <SkeletonBlock className="episode-number" />
    <SkeletonBlock className="episode-art aspect-video" />
    <div className="episode-copy"><SkeletonBlock className="skeleton-card-meta" /><SkeletonBlock className="skeleton-card-title" /><SkeletonBlock className="skeleton-card-meta" /></div>
  </div>)}</>;
}
