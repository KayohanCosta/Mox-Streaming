import { useEffect, useRef, useState } from "react";
import { fetchVideos, fetchOriginalTrailer, selectTrailerKey, type MediaItem } from "@/lib/tmdb";
import { connectYouTube, type TrailerPlayer } from "@/lib/youtube";

type Props = { item: MediaItem; type: "movie" | "tv"; muted: boolean; onAvailable: (value: boolean) => void };

/** An optional official, embeddable trailer. Never downloads or proxies media. */
export default function HeroPreview({ item, type, muted, onAvailable }: Props) {
  const [key, setKey] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<TrailerPlayer | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const local = await fetchVideos(item.id, type).catch(() => []);
        const official = selectTrailerKey(local.filter(video => video.official));
        const original = official ? null : await fetchOriginalTrailer(item.id, type).catch(() => null);
        const next = official || (original?.version === "original" ? original.key : null);
        if (active && next && /^[A-Za-z0-9_-]{11}$/.test(next)) setKey(next);
      } catch { /* static backdrop remains available */ }
    }, 2200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [item.id, type]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let intersecting = true;
    const sync = () => setVisible(intersecting && !document.hidden);
    const observer = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
      intersecting = Boolean(entries[0]?.isIntersecting && entries[0].intersectionRatio >= .35);
      sync();
    }, { threshold: [.35] }) : null;
    observer?.observe(node);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => { observer?.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);

  useEffect(() => {
    if (!key || failed || !visible || !frame.current) return;
    let initialized = false;
    const stop = connectYouTube(frame.current, p => {
      player.current = p;
      if (!initialized) {
        initialized = true;
        // Muted autoplay first; sound can only be enabled by the viewer.
        p.mute();
        p.playVideo();
      }
      const state = p.getPlayerState();
      if (state === 1) {
        setPlaying(true);
        onAvailable(true);
        if (mutedRef.current) p.mute();
        else if (p.isMuted()) p.unMute();
      } else if (state === 0) {
        setPlaying(false);
        onAvailable(false);
        setFailed(true);
      }
    }, () => { setFailed(true); setPlaying(false); onAvailable(false); });
    return () => { stop(); player.current = null; setPlaying(false); onAvailable(false); };
  }, [key, failed, visible, onAvailable]);

  useEffect(() => {
    if (muted) player.current?.mute();
    else player.current?.unMute();
  }, [muted]);

  return <div ref={ref} className={`hero-preview${playing && visible ? " is-playing" : ""}`}>
    {key && !failed && visible && <iframe ref={frame} title={`Prévia oficial de ${item.title || item.name || "destaque"}`}
      src={`https://www.youtube.com/embed/${key}?autoplay=0&mute=1&playsinline=1&controls=0&fs=0&disablekb=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
      allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" tabIndex={-1} />}
  </div>;
}
