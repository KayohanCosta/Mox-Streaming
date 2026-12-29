/** Keep the entire card (and its focus outline) inside the Home shelf. */
export function getHomeShelfCard(target: Element | null) {
  const track = target?.closest<HTMLElement>("[data-home-shelf], .acervo-shelf .mox-shelf-track");
  if (!track || !track.closest(".premium-home, .detail-related, .acervo-shelf, .title-credits")) return null;
  const card = Array.from(track.children).find(child => child.contains(target));
  return card instanceof HTMLElement ? { track, card } : null;
}

export function revealHomeShelfCard(target: Element | null) {
  const match = getHomeShelfCard(target);
  if (!match) return;
  const { track, card } = match;
  const viewport = track.getBoundingClientRect();
  const rect = card.getBoundingClientRect();
  if (!viewport.width) return;
  const inset = 10;
  const left = viewport.left + track.clientLeft + inset;
  const right = viewport.left + track.clientLeft + track.clientWidth - inset;
  const delta = rect.left < left ? rect.left - left : rect.right > right ? rect.right - right : 0;
  if (delta) {
    if (typeof track.scrollBy === "function") track.scrollBy({ left: delta, behavior: "auto" });
    else track.scrollLeft += delta;
  }
}

/** Remote arrows traverse cards in their own shelf, not unrelated sections. */
export function moveHomeShelfFocus(target: Element | null, direction: number) {
  const match = getHomeShelfCard(target);
  if (!match) return false;
  const { card } = match;
  const sibling = direction > 0 ? card.nextElementSibling : card.previousElementSibling;
  if (sibling) {
    const preferred = target?.matches(".card-save") ? sibling.querySelector<HTMLElement>(".card-save") : null;
    const next = preferred || (sibling.matches('a[href], button:not(:disabled), [tabindex="0"]') ? sibling as HTMLElement : sibling.querySelector<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]'));
    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
      revealHomeShelfCard(next);
    }
  }
  return true;
}

export function pageHomeShelf(track: HTMLElement | null, direction: number, fallbackDistance?: number) {
  if (!track) return;
  const first = track.children[0];
  const second = track.children[1];
  const pitch = first && second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
  const distance = fallbackDistance && !track.closest(".premium-home, .detail-related") ? fallbackDistance : pitch > 0 ? Math.max(1, Math.floor((track.clientWidth - 20) / pitch)) * pitch : track.clientWidth;
  if (typeof track.scrollBy === "function") track.scrollBy({ left: direction * distance, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  else track.scrollLeft += direction * distance;
}
