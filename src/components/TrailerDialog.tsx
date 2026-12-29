import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import VideoPlayer from "./VideoPlayer";

type TrailerProps = {
  title: string;
  videoKey: string | null | undefined;
  year?: string;
  backdrop?: string | null;
  onClose: () => void;
};

export default function TrailerDialog({ title, videoKey, year, backdrop, onClose }: TrailerProps) {
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLButtonElement>("[data-dialog-close]")?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, [onClose, videoKey]);

  return (
    <div className="trailer-backdrop" onClick={onClose}>
      <section ref={dialog} className="trailer-dialog" role="dialog"
        aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key !== "Tab") return;
          const nodes = e.currentTarget.querySelectorAll<HTMLElement>("button:enabled, input:enabled, a[href], iframe");
          const first = nodes[0], last = nodes[nodes.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}>
        {videoKey ? (
          <VideoPlayer key={videoKey} source="trailer" youtubeId={videoKey}
            contentTitle={title} year={year} coverUrl={backdrop} onClose={onClose} />
        ) : (
          <div className="trailer-status">
            <button data-dialog-close type="button" aria-label="Fechar trailer" onClick={onClose}><X /></button>
            <p role="status">{videoKey === undefined ? "Buscando trailer…" : "Trailer indisponível para este título."}</p>
          </div>
        )}
      </section>
    </div>
  );
}
