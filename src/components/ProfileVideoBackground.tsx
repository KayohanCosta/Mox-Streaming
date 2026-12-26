import { useEffect, useState } from 'react';

const poster = '/profile-background-hd.jpg';
const source = '/profile-background-hd.mp4';
const fallbackSource = '/login-background.mp4';

/** Decorative, silent video; the still image is also the low-motion/data-saving fallback. */
export default function ProfileVideoBackground() {
  const [play, setPlay] = useState(false);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const update = () => setPlay(!reduced?.matches && !connection?.saveData);
    update();
    if (reduced?.addEventListener) reduced.addEventListener('change', update);
    else reduced?.addListener?.(update);
    return () => {
      if (reduced?.removeEventListener) reduced.removeEventListener('change', update);
      else reduced?.removeListener?.(update);
    };
  }, []);
  return <div className="profile-video-background" aria-hidden="true">
    {play && <video src={fallback ? fallbackSource : source} poster={poster} autoPlay loop muted playsInline preload="metadata" tabIndex={-1} onError={() => { if (fallback) setPlay(false); else setFallback(true); }} />}
  </div>;
}
