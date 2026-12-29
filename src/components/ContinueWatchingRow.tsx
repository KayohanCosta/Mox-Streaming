import CatalogImage from "./CatalogImage";
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { pageHomeShelf, revealHomeShelfCard } from '@/lib/home-shelf';
import { backdropUrl, fetchTitleLogo, posterUrl, type MediaItem } from '@/lib/tmdb';
import { removeWatchProgress, type WatchProgressItem } from '@/hooks/useWatchProgress';
import { activeProfileId, getProfiles } from '@/lib/profiles';
import { DEMO_TITLES } from '@/lib/demo-titles';
import { DEMO_PROGRESS_EVENT, listDemoProgress, removeDemoProgress } from '@/lib/demo-progress';
import { accountsEnabled } from '@/lib/account';

type Entry = { key: string; href: string; title: string; sub: string; art: string | null; tmdb?: { id: number; type: 'movie' | 'tv' }; progress: number; left: string; updatedAt: number; remove: () => void };

export function timeLeft(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

function fromProgress(item: WatchProgressItem): Entry {
  const hasTime = !!item.duration && item.currentTime !== undefined;
  return {
    key: `${item.type}-${item.id}`, href: `/details/${item.type}/${item.id}?resume=1`, title: item.title,
    sub: item.type === 'tv' ? `T${item.season || 1} · E${item.episode || 1}${item.episode_title ? ` · ${item.episode_title}` : ''}` : 'Filme',
    art: item.backdrop_path ? backdropUrl(item.backdrop_path, 'w780') : item.poster_path ? posterUrl(item.poster_path, 'w342') : null,
    tmdb: { id: item.id, type: item.type }, progress: Math.max(2, Math.min(98, item.progress)),
    left: hasTime ? `Restam ${timeLeft(item.duration! - item.currentTime!)}` : `${Math.round(item.progress)}% assistido`,
    updatedAt: item.updatedAt, remove: () => removeWatchProgress(item.id, item.type),
  };
}

/** Logo oficial do título (TMDB) sobre a miniatura; sem logo, mostra o nome em texto. */
function useTitleLogo(tmdb?: Entry['tmdb']) {
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    if (!tmdb) return;
    let alive = true;
    fetchTitleLogo({ id: tmdb.id, media_type: tmdb.type } as MediaItem).then(url => { if (alive) setLogo(url); }).catch(() => {});
    return () => { alive = false; };
  }, [tmdb?.id, tmdb?.type]); // eslint-disable-line react-hooks/exhaustive-deps
  return logo;
}

function CwCard({ e }: { e: Entry }) {
  const logo = useTitleLogo(e.tmdb);
  const [broken, setBroken] = useState(false);
  const showLogo = !!logo && !broken;
  return <article className="cw-card">
    <Link to={e.href} className={`cw-art${showLogo ? ' has-logo' : ''}`} aria-label={`Continuar ${e.title}. ${e.sub}. ${e.left}`}>
      {e.art ? <CatalogImage src={e.art} width={320} height={180} alt="" loading="lazy" decoding="async" /> : <span className="cw-art-fallback" aria-hidden="true">{e.title}</span>}
      <span className="cw-shade" aria-hidden="true" />
      <span className="cw-play" aria-hidden="true"><Play size={22} fill="currentColor" /></span>
      {showLogo
        ? <img className="cw-logo" src={logo!} alt="" decoding="async" onError={() => setBroken(true)} />
        : <strong className="cw-title">{e.title}</strong>}
    </Link>
    <button type="button" className="cw-remove" aria-label={`Remover ${e.title} de continuar assistindo`} onClick={e.remove}><X size={15} /></button>
    <div className="cw-progress" role="progressbar" aria-label={`Progresso de ${e.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(e.progress)}><span style={{ width: `${e.progress}%` }} /></div>
    <p className="cw-meta"><span>{e.sub}</span><span>{e.left}</span></p>
  </article>;
}

/** "Continuar assistindo como <perfil>": miniaturas largas com barra de progresso e tempo restante. */
export default function ContinueWatchingRow({ items }: { items: WatchProgressItem[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [demo, setDemo] = useState(() => listDemoProgress());
  useEffect(() => {
    const refresh = () => setDemo(listDemoProgress());
    window.addEventListener(DEMO_PROGRESS_EVENT, refresh);
    return () => window.removeEventListener(DEMO_PROGRESS_EVENT, refresh);
  }, []);

  const entries: Entry[] = [
    ...items.filter(x => !x.completed && x.progress < 100).map(fromProgress),
    ...(accountsEnabled ? demo.filter(d => !d.completed && d.currentTime > 5).flatMap(d => {
      const t = DEMO_TITLES.find(x => x.id === d.id);
      return t ? [{ key: `demo-${t.id}`, href: `/demo/${t.id}`, title: t.name, sub: t.label, art: null, progress: Math.max(2, Math.min(98, d.currentTime / d.duration * 100)),
        left: `Restam ${timeLeft(d.duration - d.currentTime)}`, updatedAt: d.updatedAt, remove: () => removeDemoProgress(t.id) }] : [];
    }) : []),
  ].sort((a, b) => b.updatedAt - a.updatedAt);
  if (!entries.length) return null;

  const profileName = getProfiles().find(p => p.id === activeProfileId())?.name;
  return <section className="catalog-section cw-section" aria-labelledby="cw-title">
    <div className="section-heading">
      <h2 id="cw-title">{profileName ? `Continuar assistindo como ${profileName}` : 'Continuar assistindo'}</h2>
      <div className="row-arrows">
        <button aria-label="Assistidos anteriores" onClick={() => pageHomeShelf(row.current, -1)}><ChevronLeft size={18} /></button>
        <button aria-label="Próximos assistidos" onClick={() => pageHomeShelf(row.current, 1)}><ChevronRight size={18} /></button>
      </div>
    </div>
    <div ref={row} className="cw-track scrollbar-hide" data-home-shelf onFocusCapture={e => revealHomeShelfCard(e.target)}>
      {entries.map(e => <CwCard key={e.key} e={e} />)}
    </div>
  </section>;
}
