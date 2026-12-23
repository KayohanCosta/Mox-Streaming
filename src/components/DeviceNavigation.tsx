import { setPageMetadata } from "@/lib/page-metadata";
import { useEffect, useRef, useLayoutEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { moveHomeShelfFocus, revealHomeShelfCard } from "@/lib/home-shelf";
import { focusWithoutScroll, isTVMode, remoteKey, revealRemoteControl } from "@/lib/tv-navigation";
import useCardReturnFocus from "@/hooks/useCardReturnFocus";

const controls = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[role="button"][tabindex="0"],[role="link"][tabindex="0"],.credit-person[tabindex="0"]';
const arrows = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
const isPlayer = () => !!document.querySelector('.mox-player,.trailer-dialog,.rede-dialog');
const modal = () => {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
  return dialogs[dialogs.length - 1] || null;
};
function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"
    && !el.closest('[aria-hidden="true"],[inert],.pointer-events-none');
}
function options(root: ParentNode) {
  return Array.from(root.querySelectorAll<HTMLElement>(controls))
    .filter(el => el.tabIndex >= 0 && visible(el));
}
function preferred(root: ParentNode) {
  const candidates = options(root);
  return candidates.find(el => el.matches('[data-tv-initial-focus]'))
    || candidates.find(el => el.matches('.profile-option:not(.profile-add)'))
    || candidates.find(el => el.matches('.detail-back'))
    || candidates.find(el => el.matches('.mox-header-links [aria-current="page"]'))
    || candidates[0];
}

export default function DeviceNavigation() {
  useCardReturnFocus();
  const location = useLocation();
  const navigate = useNavigate();
  const route = useRef(location); route.current = location;
  const navigateRef = useRef(navigate); navigateRef.current = navigate;
  // BrowserRouter's index counts only this app's entries, not other websites.
  const initialIndex = useRef(typeof window.history.state?.idx === "number" ? window.history.state.idx : 0);
  const seen = useRef<string[]>([location.key]);
  const pageName = location.pathname === "/profiles" ? "Perfis" : location.pathname === "/my-list" ? "Minha lista" : location.pathname === "/acervo" ? "Acervo" : location.pathname === "/tv" ? "TV" : location.pathname === "/search" ? "Buscar" : location.pathname.startsWith("/category/") ? ({movies:"Filmes",series:"Séries",anime:"Animes",doramas:"Doramas",novelas:"Novelas"}[location.pathname.split("/").pop()!] || "Catálogo") : location.pathname.startsWith("/details/") ? "Detalhes do título" : "Início";

  useLayoutEffect(() => {
    const tv = isTVMode();
    document.documentElement.classList.toggle("tv-mode", tv);
    if (tv) document.documentElement.dataset.input = "remote";
  }, [location.search]);

  useEffect(() => { window.scrollTo(0,0); setPageMetadata(pageName, location.pathname); }, [location.pathname, pageName]);
  useEffect(() => {
    const index = seen.current.indexOf(location.key);
    if (index >= 0) seen.current = seen.current.slice(0, index + 1);
    else seen.current.push(location.key);
  }, [location.key]);

  useEffect(() => {
    const html = document.documentElement;
    const focus = (el: HTMLElement) => { focusWithoutScroll(el); if (isPlayer()) { el.scrollIntoView?.({block:"nearest",inline:"nearest",behavior:"auto"}); return; } revealRemoteControl(el); revealHomeShelfCard(el); };
    let frame = 0;
    let lastFocus: HTMLElement | null = null;
    const onFocus = (event: FocusEvent) => {
      const el = event.target as HTMLElement;
      if (el instanceof HTMLElement && el !== document.body) lastFocus = el;
    };
    // Recover after lazy routes, removed cards, profile changes and closed panels.
    // Do not steal a player's/iframe's focus or the card-return hook's restored focus.
    const recover = () => {
      if (html.dataset.input !== "remote" && !html.classList.contains("tv-mode")) return;
      if (isPlayer() || document.querySelector('[data-nav-drawer="open"],[data-season-dropdown]')) return;
      const root = modal() || document;
      const active = document.activeElement as HTMLElement;
      if (active && active !== document.body && active !== html && root.contains(active)
        && (visible(active) || active.matches("[data-section-heading]"))) return;
      const next = lastFocus && root.contains(lastFocus) && visible(lastFocus) && lastFocus.tabIndex >= 0
        ? lastFocus : preferred(root);
      if (next) focus(next);
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(recover); };
    const observer = new MutationObserver(schedule);
    observer.observe(document.getElementById("root") || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden","aria-hidden","disabled","inert"] });
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", schedule);
    schedule();

    const backToApp = () => {
      const current = route.current;
      const idx = window.history.state?.idx;
      const safePrevious = typeof idx === "number" ? idx > initialIndex.current : seen.current.length > 1;
      if (safePrevious) navigateRef.current(-1);
      else if (current.pathname !== "/") navigateRef.current("/", { replace: true });
      // At the app entry point, stay in MOX instead of opening an external site.
    };

    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[data-nav-drawer="open"]')) return;
      const target = event.target as HTMLElement;
      const key = remoteKey(event);
      const tv = html.classList.contains("tv-mode");
      const seasonDropdown = document.querySelector('[data-season-dropdown]');
      if (seasonDropdown || (target instanceof HTMLElement && target.closest('.season-picker-trigger') && key === 'Enter')) {
        // Radix owns focus and keyboard navigation while this anchored select is open.
        const normalized = key === 'Back' || (tv && key === 'Backspace') ? 'Escape' : key;
        if (normalized !== event.key && (arrows.includes(normalized) || normalized === 'Enter' || normalized === 'Escape')) {
          event.preventDefault(); event.stopPropagation();
          target.dispatchEvent(new KeyboardEvent('keydown', { key: normalized, bubbles: true, cancelable: true }));
        }
        return;
      }
      const dialog = modal();
      const player = document.querySelector<HTMLElement>('.mox-player');
      const playerActive = isPlayer();
      const text = target.closest('input,textarea,[contenteditable="true"]');
      const select = target.closest('select');
      const back = key === "Back" || (tv && (key === "Escape" || (key === "Backspace" && !text)));
      if (back) {
        // Player-specific behavior is unchanged; the player remains outside this phase.
        if (playerActive && key !== "Back") return;
        event.preventDefault(); event.stopPropagation();
        if (event.repeat) return;
        const close = dialog?.querySelector<HTMLButtonElement>('[data-dialog-close],[aria-label="Fechar episódios"]') || player?.querySelector<HTMLButtonElement>('[aria-label="Voltar"]');
        if (close) close.click();
        else if (playerActive) return;
        else if (document.querySelector<HTMLElement>('[data-tv-back]')) document.querySelector<HTMLElement>('[data-tv-back]')?.click();
        else backToApp();
        return;
      }
      if (event.key === "MediaPlayPause" || event.keyCode === 10252) {
        const button = player?.querySelector<HTMLButtonElement>('[aria-label="Reproduzir"],[aria-label="Pausar"]');
        if (button) { event.preventDefault();event.stopPropagation();button.click(); }
        return;
      }
      if (key === "Enter" && tv && !playerActive && !text && !select) {
        const active = document.activeElement as HTMLElement;
        // Explicit activation for controls emitting only legacy keyCode 13.
        if (active?.matches('a[href],button:not(:disabled),[role="button"],[role="link"]')) {
          event.preventDefault(); event.stopPropagation();
          if (!event.repeat) active.click();
        } else if (!active || active === document.body) {
          event.preventDefault(); recover();
        }
        return;
      }
      if (!arrows.includes(key)) return;
      if (select || (text && (!tv || !text.matches('[data-tv-text]')))) return;
      html.dataset.input = "remote";
      if (player && !dialog && !target.closest('button,a')) {
        if (key === "ArrowDown") {
          const play = player.querySelector<HTMLButtonElement>('[aria-label="Reproduzir"],[aria-label="Pausar"]');
          if (play) { event.preventDefault();event.stopPropagation();play.focus(); }
        }
        return;
      }
      const root = dialog || document;
      const active = document.activeElement as HTMLElement;
      const horizontal = key === "ArrowLeft" || key === "ArrowRight";
      const sign = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
      // Walking a shelf only needs the adjacent item, not a layout of every card.
      if (!dialog && !playerActive && horizontal && active && moveHomeShelfFocus(active, sign)) {
        event.preventDefault(); event.stopPropagation();
        const current = document.activeElement as HTMLElement;
        if (current !== active) revealRemoteControl(current);
        return;
      }
      const items = options(root);
      if (!items.length) return;
      event.preventDefault(); event.stopPropagation();
      if (!items.includes(active) && !active?.matches("[data-section-heading]")) { focus(preferred(root) || items[0]); return; }
      if (!dialog && key === "ArrowDown" && active.classList.contains("card-save")) {
        const title = active.closest(".media-card")?.querySelector<HTMLElement>("a[href]");
        if (title && visible(title)) { focus(title); return; }
      }
      const from = active.getBoundingClientRect();
      const x = from.x + from.width / 2, y = from.y + from.height / 2;
      // When navigating vertically, do not jump into cards that are horizontally clipped.
      const activeHeader = active.closest(".mox-navbar");
      const ranked = items.filter(el => el !== active && (!horizontal || !activeHeader || activeHeader.contains(el))).map(el => {
        const r = el.getBoundingClientRect();
        const rail = el.closest<HTMLElement>('[data-home-shelf],.mox-shelf-track,.cast-row');
        if (!horizontal && rail) {
          const boundary = rail.getBoundingClientRect();
          if (r.right < boundary.left + 5 || r.left > boundary.right - 5) return null;
        }
        const dx = r.x + r.width/2 - x, dy = r.y + r.height/2 - y;
        const ahead = (horizontal ? dx : dy) * sign;
        if (!horizontal && el.classList.contains("card-save") && !active.closest(".media-card")) return null;
        const cross = Math.abs(horizontal ? dy : dx);
        return { el, ahead, score: playerActive ? ahead + cross * 3 + (cross > (horizontal ? from.height : from.width) ? cross * 4 : 0) : ahead + cross * (horizontal ? 3 : 1.5) };
      }).filter(item => item && item.ahead > 5);
      // Vertical navigation enters the closest row before considering horizontal alignment.
      const distance = ranked.reduce((min,item) => Math.min(min,item.ahead),Infinity);
      const band = horizontal || playerActive ? ranked : ranked.filter(item => item.ahead <= distance + Math.max(100,window.innerHeight * .15));
      const next = band.sort((a,b) => a.score - b.score)[0]?.el;
      if (next) focus(next);
    };
    const onPointer = () => { if (!html.classList.contains("tv-mode")) delete html.dataset.input; };
    const onCardPointer = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && (event.movementX || event.movementY) && (event.target as Element)?.closest(".media-card,.editorial-card")) onPointer();
    };
    document.addEventListener("keydown",onKey,true);
    document.addEventListener("pointerdown",onPointer,{passive:true});
    document.addEventListener("pointermove",onCardPointer,{passive:true});
    return () => {
      observer.disconnect(); cancelAnimationFrame(frame);
      document.removeEventListener("focusin",onFocus); document.removeEventListener("focusout",schedule);
      document.removeEventListener("keydown",onKey,true);
      document.removeEventListener("pointerdown",onPointer); document.removeEventListener("pointermove",onCardPointer);
    };
  }, []);
  return <span className="sr-only" aria-live="polite" aria-atomic="true">{pageName}</span>;
}
