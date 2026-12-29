import { useEffect, useRef, useState } from "react";
import { ArrowLeft, RefreshCw, X, Bookmark, Check } from "lucide-react";
import { getTitle, type MediaItem } from "@/lib/tmdb";
import { isLocalOrigin, redeMuviUrl } from "@/lib/redemuvi";
import { getWatchProgress, saveWatchProgress } from "@/hooks/useWatchProgress";
import { activeProfileId } from "@/lib/profiles";
import { accountOwner } from "@/lib/account-storage";
import { toast } from "sonner";
import { formatEmbedTime, parseEmbedTime } from "@/lib/embed-progress";

type Props = { item: MediaItem; onClose: () => void; selection?: { season: number; episode: number }; fullscreen?: boolean };

export default function RedeMuviDialog({ item, onClose, selection, fullscreen = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [backup, setBackup] = useState(false);
  const title = getTitle(item);
  const src = redeMuviUrl(item, backup, selection);
  const local = isLocalOrigin(window.location.hostname);
  const type: "tv" | "movie" = (item.media_type || (item.release_date ? "movie" : "tv")) === "tv" ? "tv" : "movie";
  const scope = useRef({ owner: accountOwner(), profile: activeProfileId() });
  const previous = getWatchProgress(item.id, type, selection?.season, selection?.episode);
  const [showProgress, setShowProgress] = useState(false);
  const [position, setPosition] = useState(() => previous?.currentTime ? formatEmbedTime(previous.currentTime) : "");
  const [duration, setDuration] = useState(() => previous?.duration ? formatEmbedTime(previous.duration) : "");
  const [saved, setSaved] = useState(previous);
  const [error, setError] = useState("");
  function save(completed: boolean) {
    if (scope.current.owner !== accountOwner() || scope.current.profile !== activeProfileId()) { setError("O perfil mudou. Abra o player novamente."); return; }
    const total = parseEmbedTime(duration);
    const elapsed = parseEmbedTime(position);
    if (!completed && (elapsed === null || total === null || elapsed <= 0 || total <= elapsed)) { setError("Informe a posição e a duração total no formato minutos:segundos, com a posição menor que a duração."); return; }
    const entry = {id:item.id,type,title,poster_path:item.poster_path,backdrop_path:item.backdrop_path,season:selection?.season,episode:selection?.episode,progress:completed?100:0,completed, ...(completed ? (total && total > 0 ? {currentTime:total,duration:total} : {}) : {currentTime:elapsed!,duration:total!})};
    try { saveWatchProgress(entry); setSaved(getWatchProgress(item.id,type,selection?.season,selection?.episode)); setShowProgress(false); setError(""); toast.success(completed ? "Marcado como assistido" : "Posição salva no histórico"); }
    catch { setError("Não foi possível salvar a posição. Tente novamente."); }
  }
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
      {showProgress && <form className="rede-progress-form" aria-label="Salvar progresso manualmente" onSubmit={e => { e.preventDefault(); save(false); }}>
        <p>Informe o tempo exibido pelo player. A posição fica salva na sua conta, mas a busca no vídeo é manual.</p>
        <label>Posição <input inputMode="text" aria-label="Posição" placeholder="24:30" value={position} onChange={e => {setPosition(e.target.value);setError("");}} /></label>
        <label>Duração total <input inputMode="text" aria-label="Duração total" placeholder="1:42:00" value={duration} onChange={e => {setDuration(e.target.value);setError("");}} /></label>
        <button type="submit"><Bookmark size={15}/> Salvar posição</button>
        <button type="button" onClick={() => save(true)}><Check size={15}/> Marcar como assistido</button>
        {error && <p role="alert">{error}</p>}
      </form>}
      <footer>
        <span>Player externo com anúncios &#183; Pode abrir uma nova aba{local && " · O serviço pode bloquear a reprodução no localhost."}</span>
        <div className="rede-footer-actions">
        {saved && <span role="status">{saved.completed ? "Assistido" : saved.currentTime ? "Posição salva: " + formatEmbedTime(saved.currentTime) : ""}</span>}
        {(type === "movie" || selection) && <button type="button" aria-expanded={showProgress} onClick={() => setShowProgress(v => !v)}><Bookmark size={15}/> Progresso</button>}
        <button type="button" onClick={() => setBackup(value => !value)}>
          <RefreshCw size={15} aria-hidden="true" />
          {backup ? "Voltar ao principal" : "Tentar outro servidor"}
        </button>
        </div>
      </footer>
    </dialog>
  );
}
