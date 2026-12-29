import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Loader2, Play, X } from "lucide-react";
import { posterUrl, type Episode, type Season } from "@/lib/tmdb";
import "./EpisodePanel.css";

interface Props {
  title: string;
  episodes: Episode[];
  seasons: Season[];
  selectedSeason: number;
  activeSeason?: number;
  activeEpisode?: number;
  loading?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  progressOf?: (season: number, episode: number) => number | undefined;
  onClose: () => void;
  onSeasonChange?: (season: number) => void;
  onSelect?: (season: number, episode: number) => void;
}

const plural = (count: number) => `${count} ${count === 1 ? "episódio" : "episódios"}`;

/** Painel do player: episódios que expandem no lugar e, pela seta, a escolha de temporada. */
export default function EpisodePanel({ title, episodes, seasons, selectedSeason, activeSeason, activeEpisode, loading, failed, onRetry, progressOf, onClose, onSeasonChange, onSelect }: Props) {
  const root = useRef<HTMLElement>(null);
  const [view, setView] = useState<"episodes" | "seasons">("episodes");
  const [expanded, setExpanded] = useState<number | null>(null);
  const playingHere = activeSeason === selectedSeason;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.({ preventScroll: true });
  }, []);
  useEffect(() => {
    setExpanded(playingHere ? activeEpisode ?? null : episodes[0]?.episode_number ?? null);
  }, [playingHere, activeEpisode, episodes]);
  // Cada tela abre com o foco (e a rolagem) no item atual, para teclado e controle remoto.
  useEffect(() => {
    if (view === "episodes" && loading) return;
    const target = root.current?.querySelector<HTMLElement>("[data-current]") ?? root.current?.querySelector<HTMLElement>("[data-panel-start]");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "nearest" });
  }, [view, loading, selectedSeason]);

  return <section ref={root} role="dialog" aria-modal="true" aria-label="Lista de episódios" className="mox-episodes"
    onClick={event => event.stopPropagation()}
    onKeyDown={event => {
      if (event.key === "Escape") { event.stopPropagation(); onClose(); }
      if (event.key !== "Tab") return;
      const items = event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)");
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <header className="mox-episodes-header">
      {view === "episodes" ? <button type="button" data-panel-start className="mox-episodes-back" aria-label="Escolher temporada" onClick={() => setView("seasons")}>
        <ArrowLeft size={20} aria-hidden="true" />
      </button> : null}
      <div>
        <small>{view === "episodes" ? title : "Temporadas"}</small>
        <h2>{view === "episodes" ? `Temporada ${selectedSeason}` : title}</h2>
      </div>
      {view === "episodes" && !loading && !failed && <span className="mox-episodes-count">{plural(episodes.length)}</span>}
      <button type="button" className="mox-episodes-close" aria-label="Fechar episódios" onClick={onClose}><X size={20} aria-hidden="true" /></button>
    </header>

    {view === "seasons" ? <ul key="seasons" className="mox-episodes-scroll">
      {seasons.map(season => {
        const current = season.season_number === selectedSeason;
        return <li key={season.season_number}>
          <button type="button" className="mox-season" aria-current={current ? "true" : undefined} data-current={current ? "" : undefined}
            onClick={() => { onSeasonChange?.(season.season_number); setView("episodes"); }}>
            <span className="mox-season-art">{season.poster_path && <img src={posterUrl(season.poster_path, "w185")} alt="" loading="lazy" />}</span>
            <span className="mox-season-copy"><strong>Temporada {season.season_number}</strong><small>{[season.air_date?.slice(0, 4), plural(season.episode_count)].filter(Boolean).join(" · ")}</small></span>
            {current ? <Check size={20} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
          </button>
        </li>;
      })}
    </ul> : loading ? <p role="status" className="mox-episodes-status"><Loader2 className="animate-spin" size={22} aria-hidden="true" /> Carregando episódios…</p>
      : failed ? <div role="alert" className="mox-episodes-status"><p>Não foi possível carregar os episódios.</p><button type="button" onClick={onRetry}>Tentar novamente</button></div>
      : !episodes.length ? <p className="mox-episodes-status">Nenhum episódio lançado nesta temporada.</p>
      : <ol key={selectedSeason} className="mox-episodes-scroll">
        {episodes.map(episode => {
          const number = episode.episode_number;
          const active = playingHere && activeEpisode === number;
          const open = expanded === number;
          const progress = Math.min(100, Math.max(0, progressOf?.(selectedSeason, number) ?? 0));
          return <li key={episode.id} className={`mox-episode${open ? " is-open" : ""}${active ? " is-active" : ""}`}>
            <button type="button" className="mox-episode-row" aria-expanded={open} aria-current={active ? "true" : undefined} data-current={active ? "" : undefined}
              aria-label={`Episódio ${number}: ${episode.name}${active ? ", reproduzindo" : ""}`} onClick={() => setExpanded(open ? null : number)}>
              <span className="mox-episode-number">{number}</span>
              <strong>{episode.name}</strong>
              {progress > 0 && <span className="mox-episode-progress" role="img" aria-label={`${Math.round(progress)}% assistido`}><i style={{ width: `${progress}%` }} /></span>}
              <ChevronDown className="mox-episode-chevron" size={18} aria-hidden="true" />
            </button>
            {open && <div className="mox-episode-body">
              <button type="button" className="mox-episode-art" disabled={active} onClick={() => onSelect?.(selectedSeason, number)}
                aria-label={active ? "Assistindo agora" : `Assistir episódio ${number}`}>
                {episode.still_path && <img src={posterUrl(episode.still_path, "w500")} alt="" />}
                {active ? <span className="mox-episode-now"><i /><i /><i /><b>Assistindo</b></span> : <span className="mox-episode-play"><Play size={20} fill="currentColor" aria-hidden="true" /></span>}
              </button>
              <div>
                {!!episode.runtime && <small>{episode.runtime} min</small>}
                <p>{episode.overview || "Sinopse ainda não disponível."}</p>
              </div>
            </div>}
          </li>;
        })}
      </ol>}
  </section>;
}
