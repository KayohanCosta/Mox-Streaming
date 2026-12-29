import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { X } from "lucide-react";

export type NavigationItem = { label: string; path: string; logo?: string };
function PlatformWordmark({label, logo}: {label:string;logo?:string}) {
  const [failed, setFailed] = useState(false);
  return logo && !failed ? <span className="nav-platform-wordmark" style={{maskImage: `url(${logo})`, WebkitMaskImage: `url(${logo})`}}><img className="nav-platform-logo" src={logo} alt={label} decoding="async" onError={() => setFailed(true)}/></span> : <span>{label}</span>;
}
type Props = {
  open: boolean;
  onClose: () => void;
  items: NavigationItem[];
  platformItems?: NavigationItem[];
  genreItems?: NavigationItem[];
  pathname: string;
  activePath: string;
  trigger: RefObject<HTMLButtonElement>;
};

import { isRemoteBack, remoteKey } from "@/lib/tv-navigation";

export default function NavigationDrawer({ open, onClose, items, platformItems = [], genreItems = [], pathname, activePath, trigger }: Props) {
  const [present, setPresent] = useState(open);
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (open) { setPresent(true); return; }
    // React may restore the pre-commit focused element after layout cleanup.
    // Recover focus once the closing panel is no longer modal.
    if (panel.current?.contains(document.activeElement) && trigger.current?.isConnected) {
      trigger.current.focus({ preventScroll: true });
    }
    const timer = setTimeout(() => setPresent(false), 220);
    return () => clearTimeout(timer);
  }, [open, trigger]);

  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const drawer = panel.current;
    const opener = trigger.current;
    const root = document.getElementById("root");
    const body = document.body;
    const html = document.documentElement;
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;
    const oldBody = { position: body.style.position, top: body.style.top, left: body.style.left, width: body.style.width, overflow: body.style.overflow };
    const oldOverflow = html.style.overflow;
    const oldScrollBehavior = html.style.scrollBehavior;
    const oldHidden = root?.getAttribute("aria-hidden") ?? null;
    const alreadyInert = root?.hasAttribute("inert");
    const focusables = () => Array.from(drawer.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)"));
    const firstFocus = () => drawer.querySelector<HTMLElement>('[aria-current]') || focusables()[0];
    firstFocus()?.focus({ preventScroll: true });
    firstFocus()?.scrollIntoView?.({block:"nearest",inline:"nearest",behavior:"auto"});
    root?.setAttribute("inert", "");
    root?.setAttribute("aria-hidden", "true");
    // Fixed body also prevents scrolling on mobile browsers without reliable overflow locking.
    Object.assign(body.style, { position: "fixed", top: `${-scrollY}px`, left: `${-scrollX}px`, width: "100%", overflow: "hidden" });
    html.style.overflow = "hidden";

    const keepFocus = (event: FocusEvent) => {
      if (!drawer.contains(event.target as Node)) firstFocus()?.focus({ preventScroll: true });
    };
    const onKey = (event: KeyboardEvent) => {
      const key = remoteKey(event);
      if (isRemoteBack(event)) { event.preventDefault();event.stopPropagation();if (!event.repeat) closeRef.current();return; }
      if (key === "Enter" && html.classList.contains("tv-mode")) { event.preventDefault();event.stopPropagation();if (!event.repeat) (document.activeElement as HTMLElement)?.click();return; }
      const arrow = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key);
      if (!arrow && key !== "Tab") return;
      const controls = focusables();
      if (!controls.length) return;
      event.preventDefault(); event.stopPropagation();
      if (arrow) html.dataset.input = "remote";
      const previous = key === "ArrowLeft" || key === "ArrowUp" || (key === "Tab" && event.shiftKey);
      const index = controls.indexOf(document.activeElement as HTMLElement);
      const next = controls[index < 0 ? (previous ? controls.length - 1 : 0) : (index + (previous ? -1 : 1) + controls.length) % controls.length];
      next.focus({ preventScroll: true });
      next.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "auto" });
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", keepFocus);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", keepFocus);
      if (!alreadyInert) root?.removeAttribute("inert");
      if (oldHidden === null) root?.removeAttribute("aria-hidden"); else root?.setAttribute("aria-hidden", oldHidden);
      Object.assign(body.style, oldBody);
      html.style.overflow = oldOverflow;
      html.style.scrollBehavior = "auto";
      window.scrollTo(scrollX, scrollY);
      html.style.scrollBehavior = oldScrollBehavior;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, trigger]);

  if (!open && !present) return null;
  return createPortal(
    <div className={`nav-drawer-layer${open ? " is-open" : " is-closing"}`} aria-hidden={!open || undefined}>
      <div className="nav-drawer-backdrop" aria-hidden="true" onClick={() => closeRef.current()} />
      <section ref={panel} id="mox-navigation-drawer" className="nav-drawer" data-nav-drawer={open ? "open" : undefined}
        role={open ? "dialog" : undefined} aria-modal={open || undefined} aria-labelledby="mox-navigation-title">
        <header className="nav-drawer-header">
          <button type="button" data-dialog-close className="nav-icon nav-drawer-close" tabIndex={open ? 0 : -1} aria-label="Fechar menu" onClick={() => closeRef.current()}><X size={24} /></button>
        </header>
        <h2 className="sr-only" id="mox-navigation-title">Menu de navegação</h2>
        <nav aria-label="Seções MOX" className="nav-drawer-links">
          {items.map(({ label, path }) => <Link key={path} to={path} replace tabIndex={open ? 0 : -1}
            className={`nav-drawer-link${activePath === path ? " is-active" : ""}`} aria-current={pathname === path ? "page" : activePath === path ? "location" : undefined}
            onClick={event => { if (pathname === path) { event.preventDefault(); closeRef.current(); } }}>
            <span>{label}</span>
          </Link>)}
          {platformItems.length > 0 && <>
            <h3 className="nav-drawer-group-title nav-drawer-streamings-title">Streamings</h3>
            {platformItems.map(({label,path,logo}) => <Link key={path} to={path} replace tabIndex={open ? 0 : -1}
              className={`nav-drawer-link nav-drawer-platform${activePath === path ? " is-active" : ""}`} aria-label={label}
              aria-current={pathname === path ? "page" : activePath === path ? "location" : undefined}
              onClick={event => { if (pathname === path) { event.preventDefault(); closeRef.current(); } }}>
              <PlatformWordmark label={label} logo={logo}/>
            </Link>)}
          </>}
          {genreItems.length > 0 && <>
            <h3 className="nav-drawer-group-title">Gêneros</h3>
            {genreItems.map(({label,path}) => <Link key={path} to={path} replace tabIndex={open ? 0 : -1}
              className={`nav-drawer-link nav-drawer-genre${activePath === path ? " is-active" : ""}`} aria-current={pathname === path ? "page" : activePath === path ? "location" : undefined}
              onClick={event => { if (pathname === path) { event.preventDefault(); closeRef.current(); } }}><span>{label}</span></Link>)}
          </>}
        </nav>
      </section>
    </div>, document.body,
  );
}
