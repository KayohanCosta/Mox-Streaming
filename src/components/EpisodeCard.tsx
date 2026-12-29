import CatalogImage from "./CatalogImage";
import { posterUrl, tmdbSrcSet, type Episode } from "@/lib/tmdb";

export default function EpisodeCard({ episode }: { episode: Episode }) {
  return (
    <article className="detail-episode-card group" aria-label={`Episódio ${episode.episode_number}: ${episode.name}`}>
      <span className="episode-number" aria-hidden="true">{String(episode.episode_number).padStart(2, "0")}</span>
      <div className="aspect-video relative bg-secondary episode-art">
        <CatalogImage width={500} height={281} src={episode.still_path ? posterUrl(episode.still_path, "w300") : "/placeholder.svg"} srcSet={episode.still_path ? tmdbSrcSet(posterUrl(episode.still_path, "w300"), [185, 300]) : undefined} sizes="(max-width: 700px) 130px, 200px"
          alt="" loading="lazy" className="w-full h-full object-cover" />
      </div>
      <div className="episode-copy">
        <div className="episode-heading"><h4>{episode.name}</h4>{!!episode.runtime && <span className="episode-runtime">{episode.runtime} min</span>}</div>
        {episode.overview && <p>{episode.overview}</p>}
      </div>
    </article>
  );
}
