import CatalogImage from "./CatalogImage";
import { Play } from "lucide-react";
import { posterUrl, tmdbSrcSet, type Episode } from "@/lib/tmdb";

interface Props {
  episode: Episode;
  season: number;
  playable: boolean;
  progress?: number;
  checkingOnPlay?: boolean;
  onPlay: (season: number, episode: number, origin: HTMLElement) => void;
}

export default function AvailableEpisodeCard({ episode, season, playable, progress, checkingOnPlay, onPlay }: Props) {
  const play = (origin: HTMLElement) => { if (playable) onPlay(season, episode.episode_number, origin); };
  return (
    <div onClick={event => play(event.currentTarget)} role="button" tabIndex={playable ? 0 : -1}
      aria-label={`${playable ? checkingOnPlay ? "Verificar fonte do episódio" : "Assistir episódio" : "Episódio"} ${episode.episode_number}: ${episode.name}`}
      aria-disabled={!playable} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); play(event.currentTarget); } }}
      className="detail-episode-card group">
      <span className="episode-number" aria-hidden="true">{String(episode.episode_number).padStart(2, "0")}</span>
      <div className="aspect-video relative bg-secondary episode-art">
        <CatalogImage width={500} height={281} src={episode.still_path ? posterUrl(episode.still_path, "w300") : "/placeholder.svg"} srcSet={episode.still_path ? tmdbSrcSet(posterUrl(episode.still_path,"w300"),[185,300]) : undefined} sizes="(max-width: 700px) 130px, 200px"
          alt="" loading="lazy" className="w-full h-full object-cover" />
        {playable && <div className="episode-play-overlay" aria-hidden="true"><span><Play size={19} fill="currentColor" /></span></div>}
        {typeof progress === "number" && progress > 0 && progress < 100 && <div className="episode-progress" role="progressbar" aria-label="Progresso assistido" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${progress}%`}} /></div>}
      </div>
      <div className="episode-copy">
        <div className="episode-heading"><h4>{episode.name}</h4>{!!episode.runtime && <span className="episode-runtime">{episode.runtime} min</span>}</div>
        {episode.overview && <p>{episode.overview}</p>}
      </div>
    </div>
  );
}
