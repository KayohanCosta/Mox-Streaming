import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDetails, fetchSeasonEpisodes, getTitle, type Episode, type Season } from "@/lib/tmdb";
import { releasedEpisodes } from "@/lib/episode-list";

export type EpisodeRef = { season: number; episode: number };
export type NextEpisode = EpisodeRef & { name: string; still: string | null };

/** Temporadas, lista do painel e próximo episódio já lançado da série em reprodução. */
export default function useEpisodeGuide(seriesId: number | undefined, current: EpisodeRef | undefined) {
  const [title, setTitle] = useState("");
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState(current?.season ?? 1);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [next, setNext] = useState<NextEpisode | undefined>();
  const requests = useRef(new Map<string, Promise<Episode[]>>());
  const season = current?.season, episode = current?.episode;

  const load = useCallback((number: number) => {
    const key = `${seriesId}:${number}`;
    const existing = requests.current.get(key);
    if (existing) return existing;
    const request = fetchSeasonEpisodes(seriesId!, number).then(list => releasedEpisodes(list));
    request.catch(() => requests.current.delete(key));
    requests.current.set(key, request);
    return request;
  }, [seriesId]);

  useEffect(() => {
    if (!seriesId) return;
    let active = true;
    fetchDetails(seriesId, "tv").then(details => {
      if (!active) return;
      setTitle(getTitle(details));
      setSeasons((details.seasons ?? []).filter(item => item.season_number > 0));
    }).catch(() => { /* O vídeo continua; a lista mostra a temporada atual. */ });
    return () => { active = false; };
  }, [seriesId, attempt]);

  useEffect(() => { if (season) setSelectedSeason(season); }, [season, episode]);

  useEffect(() => {
    if (!seriesId) return;
    let active = true;
    setLoading(true); setFailed(false);
    load(selectedSeason).then(list => { if (active) setEpisodes(list); })
      .catch(() => { if (active) { setEpisodes([]); setFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [seriesId, selectedSeason, load, attempt]);

  useEffect(() => {
    setNext(undefined);
    if (!seriesId || !season || !episode) return;
    let active = true;
    const find = async (): Promise<NextEpisode | undefined> => {
      const same = (await load(season)).find(item => item.episode_number > episode);
      if (same) return { season, episode: same.episode_number, name: same.name, still: same.still_path };
      const following = seasons.filter(item => item.season_number > season).sort((a, b) => a.season_number - b.season_number)[0];
      const first = following && (await load(following.season_number))[0];
      return first ? { season: following.season_number, episode: first.episode_number, name: first.name, still: first.still_path } : undefined;
    };
    find().then(value => { if (active) setNext(value); }).catch(() => {});
    return () => { active = false; };
  }, [seriesId, season, episode, seasons, load, attempt]);

  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { title, seasons, selectedSeason, setSelectedSeason, episodes, loading, failed, retry, next };
}
