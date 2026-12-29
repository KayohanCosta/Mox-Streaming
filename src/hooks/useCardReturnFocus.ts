import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { revealHomeShelfCard } from "@/lib/home-shelf";

const cardLinks = '.media-card > a[href], .editorial-card[href], .resume-card[href], .hero-actions a[href]';
const railSelector = '[data-home-shelf], .mox-shelf-track';
const scopeOf = (link: Element) => {
  const section = link.closest('section');
  return section?.getAttribute('aria-label') || section?.querySelector('h2')?.textContent || '';
};
type Origin = { href: string; scope: string; index: number; top: number; railLeft: number };
const candidates = (origin: Pick<Origin, 'href' | 'scope'>) => Array.from(document.querySelectorAll<HTMLAnchorElement>(cardLinks))
  .filter(link => link.getAttribute('href') === origin.href && scopeOf(link) === origin.scope);

/** A location entry owns its origin, including the exact shelf when a title repeats. */
export default function useCardReturnFocus() {
  const { key, pathname, search, hash } = useLocation();
  const navigation = useNavigationType();
  const origins = useRef(new Map<string, Origin>());
  const previousUrl = useRef(`${pathname}${search}${hash}`);

  useEffect(() => {
    const remember = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const link = target?.closest<HTMLAnchorElement>(cardLinks) || (target?.closest('.card-watch-link') ? target.closest('.media-card')?.querySelector<HTMLAnchorElement>('.media-card-link') : null);
      const href = link?.getAttribute('href');
      if (!link || !href?.startsWith('/details/')) return;
      const scope = scopeOf(link);
      const rail = link.closest<HTMLElement>(railSelector);
      if (origins.current.size >= 40) origins.current.delete(origins.current.keys().next().value!);
      origins.current.set(key, { href, scope, index: candidates({href, scope}).indexOf(link), top: window.scrollY, railLeft: rail?.scrollLeft || 0 });
    };
    document.addEventListener('click', remember, true);
    return () => document.removeEventListener('click', remember, true);
  }, [key]);

  useEffect(() => {
    const url = `${pathname}${search}${hash}`;
    const changedPage = previousUrl.current !== url;
    previousUrl.current = url;
    // Same-URL history entries belong to the navigation drawer, not a card return.
    if (navigation !== 'POP' || !changedPage) return;
    const origin = origins.current.get(key);
    if (!origin) return;
    let frame = 0;
    // eslint-disable-next-line prefer-const -- assigned after the closures that read them
    let observer: MutationObserver | undefined;
    // eslint-disable-next-line prefer-const
    let timeout: ReturnType<typeof setTimeout>;
    const stop = () => {
      observer?.disconnect(); cancelAnimationFrame(frame); clearTimeout(timeout);
      document.removeEventListener('pointerdown', stop, true);
      document.removeEventListener('keydown', stop, true);
    };
    const restore = () => {
      const link = candidates(origin)[Math.max(0, origin.index)];
      if (!link || !link.getBoundingClientRect().width) return;
      stop();
      window.scrollTo({ top: origin.top, behavior: 'auto' });
      const rail = link.closest<HTMLElement>(railSelector);
      if (rail) rail.scrollLeft = origin.railLeft;
      link.focus({ preventScroll: true });
      link.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      revealHomeShelfCard(link);
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(restore); };
    observer = new MutationObserver(schedule);
    observer.observe(document.getElementById('root') || document.body, { childList: true, subtree: true });
    document.addEventListener('pointerdown', stop, true);
    document.addEventListener('keydown', stop, true);
    timeout = setTimeout(stop, 12000);
    schedule();
    return stop;
  }, [key, navigation, pathname, search, hash]);
}
