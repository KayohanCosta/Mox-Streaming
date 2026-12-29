import { useEffect, useState } from 'react';
import { fetchVideos, fetchOriginalTrailer, selectTrailerKey } from '@/lib/tmdb';

type TrailerState = { key: string | null; version?: 'portuguese' | 'original'; status: 'loading' | 'ready' | 'missing' | 'error'; title: string };

export function useTitleTrailer(id?: string, type?: string) {
  const title = `${type}:${id}`;
  const [state, setState] = useState<TrailerState>({ key: null, status: 'loading', title });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id || (type !== 'movie' && type !== 'tv')) return;
    let active = true;
    setState({ key: null, status: 'loading', title });
    async function findTrailer() {
      const key = selectTrailerKey(await fetchVideos(Number(id), type as 'movie' | 'tv'));
      if (key) return { key, version: 'portuguese' as const };
      return fetchOriginalTrailer(Number(id), type as 'movie' | 'tv');
    }
    findTrailer().then(result => {
      if (active) setState(result ? { ...result, status: 'ready', title } : { key: null, status: 'missing', title });
    }).catch(() => { if (active) setState({ key: null, status: 'error', title }); });
    return () => { active = false; };
  }, [id, type, title, attempt]);
  return { ...(state.title === title ? state : { key: null, version: undefined, status: 'loading' as const }), retry: () => setAttempt(n => n + 1) };
}
