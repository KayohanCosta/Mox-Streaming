import { useEffect, useState } from 'react';
import { fetchCinemaAvailability } from '@/lib/tmdb';

export function useCinemaAvailability(id?: string, type?: string) {
  const key = `${type}:${id}`;
  const [state, setState] = useState<{ key: string; listed: boolean }>({ key: '', listed: false });
  useEffect(() => {
    if (type !== 'movie' || !id) return;
    let active = true;
    fetchCinemaAvailability(Number(id)).then(listed => {
      if (active) setState({ key, listed });
    }).catch(() => { if (active) setState({ key, listed: false }); });
    return () => { active = false; };
  }, [key, id, type]);
  return state.key === key && state.listed;
}
