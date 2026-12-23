import { useEffect, useState } from 'react';
import { fetchTitleSynopsis, type MediaItem, type TitleSynopsis } from '@/lib/tmdb';

/** Keep partial details interactive while the missing synopsis is resolved. */
export function useTitleSynopsis(item: MediaItem | null | undefined, type: 'movie' | 'tv') {
  const key = item ? type + ':' + item.id : '';
  const existing = item?.overview?.trim();
  const originalLanguage = item?.original_language;
  const [result, setResult] = useState<{key: string; synopsis: TitleSynopsis | null} | null>(null);
  useEffect(() => {
    if (!item || existing) return;
    let active = true;
    void fetchTitleSynopsis(item, type).then(synopsis => { if (active) setResult({ key, synopsis }); })
      .catch(() => { if (active) setResult({ key, synopsis: null }); });
    return () => { active = false; };
  }, [key, existing, originalLanguage]);
  const synopsis = existing ? {text: existing, language: 'pt-BR'} : result?.key === key ? result.synopsis : null;
  return { synopsis, loading: Boolean(key && !existing && result?.key !== key) };
}
