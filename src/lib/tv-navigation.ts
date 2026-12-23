const TV_KEY = "mox.tv-mode";
export function isTVMode() {
  const override = new URLSearchParams(window.location.search).get("tv");
  if (override === "1" || override === "0") {
    try { sessionStorage.setItem(TV_KEY, override); } catch { /* storage unavailable */ }
    return override === "1";
  }
  try {
    const saved = sessionStorage.getItem(TV_KEY);
    if (saved !== null) return saved === "1";
  } catch { /* storage unavailable */ }
  return /Smart[ -]?TV|Tizen|Web0S|WebOS|Android TV|GoogleTV|BRAVIA|AFT|NetCast|HbbTV|Viera|VIDAA|Hisense|\bTV Safari\b/i.test(navigator.userAgent);
}
const legacyKeys: Record<number, string> = {
  13: "Enter", 27: "Escape", 37: "ArrowLeft", 38: "ArrowUp", 39: "ArrowRight", 40: "ArrowDown",
  461: "Back", 10009: "Back", 166: "Back",
};
export function remoteKey(event: KeyboardEvent) {
  const back = [461, 10009, 166].includes(event.keyCode);
  if (back || ["BrowserBack", "GoBack", "Back", "XF86Back"].includes(event.key)) return "Back";
  if (event.key === "Return") return "Enter";
  if (["Up", "Down", "Left", "Right"].includes(event.key)) return "Arrow" + event.key;
  if (!event.key || event.key === "Unidentified") return legacyKeys[event.keyCode] || "";
  return event.key;
}
export function isRemoteBack(event: KeyboardEvent) {
  const key = remoteKey(event);
  return key === "Back" || key === "Escape";
}
export function focusWithoutScroll(element: HTMLElement) {
  try { element.focus({ preventScroll: true }); } catch { element.focus(); }
}
export function revealRemoteControl(element: HTMLElement) {
  const html = document.documentElement;
  const old = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  try { element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" }); } catch { element.scrollIntoView?.(false); }
  // Fixed navigation is already in the visible area.
  if (element.closest(".mox-navbar,.nav-drawer,.tv-keyboard-dialog,.catalog-filter-dialog,.season-picker-dropdown")) { html.style.scrollBehavior = old; return; }
  const header = document.querySelector<HTMLElement>(".mox-navbar");
  const safe = document.documentElement.classList.contains("tv-mode") ? Math.round(window.innerHeight * .035) : 12;
  const top = (header?.getBoundingClientRect().bottom || 0) + safe;
  const bottom = window.innerHeight - safe;
  const rect = element.getBoundingClientRect();
  if (rect.top < top) window.scrollBy(0, rect.top - top);
  else if (rect.bottom > bottom && rect.height < bottom - top) window.scrollBy(0, rect.bottom - bottom);
  html.style.scrollBehavior = old;
}
