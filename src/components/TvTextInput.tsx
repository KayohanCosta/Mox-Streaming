import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Delete, X, Check } from "lucide-react";
import { focusWithoutScroll, isRemoteBack, isTVMode, remoteKey } from "@/lib/tv-navigation";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  /** Usa o teclado nativo da TV em vez do teclado em tela do MOX. */
  nativeKeyboard?: boolean;
  value: string;
  onValueChange: (value: string) => void;
};
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const extra = "0123456789ÁÀÂÃÉÊÍÓÔÕÚÜÇÍ";
export default function TvTextInput({ value, onValueChange, nativeKeyboard = false, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [alternate, setAlternate] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const keyboard = useRef<HTMLElement>(null);
  const tvMode = isTVMode();
  const tv = tvMode && !nativeKeyboard;
  const close = (commit: boolean) => {
    if (commit) onValueChange(draft);
    setOpen(false);
  };
  const openKeyboard = () => { setDraft(value); setAlternate(false); setOpen(true); };
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open) {
      if (wasOpen.current && input.current?.isConnected) focusWithoutScroll(input.current);
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    const panel = keyboard.current;
    if (!panel) return;
    const root = document.getElementById("root");
    const hidden = root?.getAttribute("aria-hidden") ?? null;
    const inert = root?.hasAttribute("inert");
    const overflow = document.body.style.overflow;
    const first = panel.querySelector<HTMLElement>("[data-tv-initial-focus]");
    if (first) focusWithoutScroll(first);
    root?.setAttribute("inert", "");
    root?.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "hidden";
    const trap = (event: FocusEvent) => {
      if (!panel.contains(event.target as Node) && first) focusWithoutScroll(first);
    };
    document.addEventListener("focusin", trap);
    return () => {
      document.removeEventListener("focusin", trap);
      if (!inert) root?.removeAttribute("inert");
      if (hidden === null) root?.removeAttribute("aria-hidden"); else root?.setAttribute("aria-hidden", hidden);
      document.body.style.overflow = overflow;
    };
  }, [open]);
  const append = (char: string) => setDraft(previous => (previous + char).slice(0, props.maxLength || 100));
  return <>
    <input {...props} ref={input} value={value} onChange={event => onValueChange(event.target.value)}
      data-tv-text={tvMode ? "" : undefined} readOnly={tv || props.readOnly} inputMode={tv ? "none" : props.inputMode}
      aria-haspopup={tv ? "dialog" : undefined}
      onClick={event => { props.onClick?.(event); if (tv) openKeyboard(); }}
      onKeyDown={event => {
        props.onKeyDown?.(event);
        if (tv && remoteKey(event.nativeEvent) === "Enter") { event.preventDefault(); event.stopPropagation(); openKeyboard(); }
      }}/>
    {open && createPortal(
      <div className="tv-keyboard-backdrop" onClick={event => event.stopPropagation()}>
        <section ref={keyboard} className="tv-keyboard-dialog" role="dialog" aria-modal="true" aria-label="Teclado para TV"
          onKeyDown={event => {
            if (isRemoteBack(event.nativeEvent)) { event.preventDefault();event.stopPropagation();close(false); }
            if (event.key === "Tab") {
              const keys = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
              const index = keys.indexOf(document.activeElement as HTMLButtonElement);
              event.preventDefault();keys[(index + (event.shiftKey ? -1 : 1) + keys.length) % keys.length]?.focus();
            }
          }}>
          <div className="tv-keyboard-heading"><h2>Teclado</h2><button type="button" data-dialog-close aria-label="Fechar teclado" onClick={() => close(false)}><X size={24}/></button></div>
          <div className="tv-keyboard-value" aria-live="polite">{draft || props.placeholder || "Digite o texto"}</div>
          <div className="tv-keyboard-grid">
            {Array.from(alternate ? extra : letters).map((char,index) => <button key={char + index} type="button" data-tv-initial-focus={index === 0 ? "" : undefined} onClick={() => append(char.toLocaleLowerCase("pt-BR"))}>{char}</button>)}
          </div>
          <div className="tv-keyboard-actions">
            <button type="button" onClick={() => setAlternate(!alternate)}>{alternate ? "A–Z" : "123 / acentos"}</button>
            <button type="button" onClick={() => append(" ")}>Espaço</button>
            <button type="button" aria-label="Apagar caractere" onClick={() => setDraft(previous => previous.slice(0,-1))}><Delete size={22}/></button>
            <button type="button" className="tv-keyboard-done" onClick={() => close(true)}><Check size={22}/> Concluir</button>
          </div>
        </section>
      </div>, document.body
    )}
  </>;
}
