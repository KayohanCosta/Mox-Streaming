import { useEffect, useRef, useState } from "react";
import type { AdBreakKind, AdCreative } from "@/lib/ads";

/**
 * Tela de intervalo do player. Cobre o vídeo, mostra "Anúncio X de Y" e a contagem para o conteúdo voltar.
 * A contagem só avança com a aba visível, para o anúncio não ser "pulado" em segundo plano.
 */
export default function AdBreak({ kind, ads, title, onDone }: { kind: AdBreakKind; ads: AdCreative[]; title: string; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const done = useRef(false);
  const ad = ads[index];
  const total = ads.reduce((sum, item) => sum + item.seconds, 0);
  const before = ads.slice(0, index).reduce((sum, item) => sum + item.seconds, 0);
  const remaining = Math.max(0, Math.ceil(total - before - elapsed));
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") setElapsed(value => value + 0.25); }, 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!ad || elapsed < ad.seconds) return;
    if (index + 1 < ads.length) { setIndex(index + 1); setElapsed(0); return; }
    if (!done.current) { done.current = true; onDone(); }
  }, [elapsed, ad, index, ads.length, onDone]);
  useEffect(() => { if (!ads.length && !done.current) { done.current = true; onDone(); } }, [ads.length, onDone]);
  if (!ad) return null;
  return (
    <div className="ad-break" role="group" aria-label={kind === "pre" ? "Anúncio antes do conteúdo" : "Intervalo de anúncios"} style={{ "--ad-hue": ad.hue } as React.CSSProperties}>
      <div className="ad-break-top">
        <span className="ad-break-label">{kind === "pre" ? "Anúncio" : "Intervalo"}</span>
        <span className="ad-break-count">Anúncio {index + 1} de {ads.length}</span>
      </div>
      <div className="ad-break-creative" key={ad.id}>
        <p className="ad-break-eyebrow">{ad.eyebrow}</p>
        <h2>{ad.title}</h2>
        <p className="ad-break-body">{ad.body}</p>
      </div>
      <div className="ad-break-bottom">
        <div className="ad-break-bars" aria-hidden="true">
          {ads.map((item, i) => <span key={`${item.id}-${i}`}><i style={{ width: `${i < index ? 100 : i === index ? Math.min(100, (elapsed / item.seconds) * 100) : 0}%` }} /></span>)}
        </div>
        <p className="ad-break-resume" role="status" aria-live="polite">{title} volta em {remaining}s</p>
      </div>
    </div>
  );
}
