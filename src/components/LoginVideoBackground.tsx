import { useEffect, useState } from 'react';

const poster = '/login-background.jpg';
const source = '/login-background.mp4';

/** Decorative, silent video; the still image is also the low-motion/TV fallback. */
export default function LoginVideoBackground() {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const update = () => setPlay(!reduced?.matches && !connection?.saveData && !document.documentElement.classList.contains('tv-mode'));
    update();
    if (reduced?.addEventListener) reduced.addEventListener('change', update);
    else reduced?.addListener?.(update);
    return () => {
      if (reduced?.removeEventListener) reduced.removeEventListener('change', update);
      else reduced?.removeListener?.(update);
    };
  }, []);
  return <div className="login-video-background" aria-hidden="true">
    {play && <video src={source} poster={poster} autoPlay loop muted playsInline preload="metadata" tabIndex={-1} />}
  </div>;
}
