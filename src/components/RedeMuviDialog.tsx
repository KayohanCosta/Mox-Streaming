import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, X } from "lucide-react";
import { getTitle, type MediaItem } from "@/lib/tmdb";
import { isLocalOrigin, redeMuviUrl } from "@/lib/redemuvi";

type Props = { item: MediaItem; onClose: () => void; selection?: { season: number; episode: number }; fullscreen?: boolean };

export default function RedeMuviDialog({ item, onClose, selection, fullscreen = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [backup, setBackup] = useState(false);
  const title = getTitle(item);
  const src = redeMuviUrl(item, backup, selection);
  const local = isLocalOrigin(window.location.hostname);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, []);

  if (!src) return null;
  return (
    <dialog ref={dialog} className={`rede-dialog${fullscreen ? " rede-dialog--fullscreen" : ""}`} role="dialog" aria-modal="true"
      aria-labelledby="rede-heading" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <header>
        {fullscreen && <button type="button" aria-label="Voltar" onClick={onClose}><ArrowLeft size={20}/></button>}
        <div>
          <span className="eyebrow">MOX · PLAYER EXTERNO</span>
          <h2 id="rede-heading">{title}</h2>
          {selection && <span className="text-xs text-muted-foreground">Temporada {selection.season} · Episódio {selection.episode}</span>}
        </div>
        {!fullscreen && <button type="button" data-dialog-close aria-label="Fechar player" onClick={onClose}>
          <X size={20} />
        </button>}
      </header>
      <iframe key={src} src={src} title={`RedeMuvi — ${title}`}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      <footer>
        <span>Player externo com anúncios &#183; Pode abrir uma nova aba{local && " · O serviço pode bloquear a reprodução no localhost."}</span>
        <button type="button" onClick={() => setBackup(value => !value)}>
          <RefreshCw size={15} aria-hidden="true" />
          {backup ? "Voltar ao principal" : "Tentar outro servidor"}
        </button>
      </footer>
    </dialog>
  );
}
