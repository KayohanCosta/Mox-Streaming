import { useEffect, useState, type RefObject } from 'react';

// Share viewport measurements across all the cards with the same look-ahead.
type Pool = { observer: IntersectionObserver; callbacks: Map<Element, () => void> };
const pools = new Map<number, Pool>();

// Older TV engines lack IntersectionObserver: use one throttled scroll/resize
// listener for all deferred images instead of reading layout once per image.
const legacy = new Map<Element, { margin: number; reveal: () => void }>();
let legacyFrame = 0;
function checkLegacy() {
  if (legacyFrame) return;
  legacyFrame = window.requestAnimationFrame(() => {
    legacyFrame = 0;
    for (const [element, { margin, reveal }] of legacy) {
      const rect = element.getBoundingClientRect();
      if (rect.top < window.innerHeight + margin && rect.bottom > -margin &&
          rect.left < window.innerWidth + margin && rect.right > -margin) reveal();
    }
  });
}
function observeLegacy(element: Element, margin: number, reveal: () => void) {
  if (!legacy.size) {
    window.addEventListener("scroll", checkLegacy, true);
    window.addEventListener("resize", checkLegacy);
  }
  legacy.set(element, { margin, reveal });
  checkLegacy();
  return () => {
    legacy.delete(element);
    if (!legacy.size) {
      window.removeEventListener("scroll", checkLegacy, true);
      window.removeEventListener("resize", checkLegacy);
      window.cancelAnimationFrame(legacyFrame);
      legacyFrame = 0;
    }
  };
}

function observeOnce(element: Element, margin: number, reveal: () => void) {
  let pool = pools.get(margin);
  if (!pool) {
    const callbacks = new Map<Element, () => void>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) callbacks.get(entry.target)?.();
      }
    }, { rootMargin: `${margin}px` });
    pool = { observer, callbacks };
    pools.set(margin, pool);
  }
  const { observer, callbacks } = pool;
  callbacks.set(element, reveal);
  observer.observe(element);
  return () => {
    callbacks.delete(element);
    observer.unobserve(element);
    if (!callbacks.size) {
      observer.disconnect();
      pools.delete(margin);
    }
  };
}

/** Lazy sections/cards with a scroll fallback for older television browsers. */
export default function useNearViewport(ref:RefObject<HTMLElement>, enabled=true,margin=400, shared=false) {
  const [near,setNear]=useState(false);
  useEffect(()=>{
    if(!enabled||near||!ref.current)return;
    const element=ref.current;
    if(typeof window.IntersectionObserver==='function'){
      if (shared) return observeOnce(element, margin, () => setNear(true));
      const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:`${margin}px`});
      observer.observe(element);
      return()=>observer.disconnect();
    }
    if (shared) return observeLegacy(element, margin, () => setNear(true));
    const check=()=>{const rect=element.getBoundingClientRect();if(rect.top<window.innerHeight+margin&&rect.bottom>-margin&&rect.left<window.innerWidth+margin&&rect.right>-margin)setNear(true);};
    check();
    window.addEventListener('scroll',check,true);window.addEventListener('resize',check);
    return()=>{window.removeEventListener('scroll',check,true);window.removeEventListener('resize',check);};
  },[enabled,near,margin,ref,shared]);
  return near;
}
