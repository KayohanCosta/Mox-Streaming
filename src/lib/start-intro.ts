import logoUrl from '../assets/mox.webp';
import { createIntroScene, INTRO_DURATION } from './intro-scene';
import { isTVMode, remoteKey } from './tv-navigation';
import '../opening.css';

const fadeDuration = 540;

/** Shows the existing MOX opening on an explicit, successful profile selection. */
export function startIntro(root = document.getElementById('root')) {
  if (!root || document.querySelector('.mox-opening')) return;
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (motion?.matches || document.hidden) return;
  const tv = isTVMode();

  const overlay = document.createElement('button');
  overlay.type = 'button';
  overlay.className = 'mox-opening';
  overlay.setAttribute('aria-label', 'Pular abertura da MOX');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  overlay.appendChild(canvas);
  const image = new Image();
  let frame = 0;
  let deadline = 0;
  let scene: ReturnType<typeof createIntroScene> = null;
  let finished = false;
  const resize = () => scene?.resize();
  const skip = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = remoteKey(event);
    if (!['Enter', 'Escape', 'Back', ' ', 'Tab', 'Backspace'].includes(key) && !key.startsWith('Arrow')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    finish();
  };
  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
    image.onload = image.onerror = null;
    window.removeEventListener('keydown', skip, true);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pagehide', finish);
    document.removeEventListener('visibilitychange', finish);
    motion?.removeEventListener?.('change', finish);
    document.documentElement.classList.remove('mox-opening-active');
    root.removeAttribute('inert');
    overlay.remove();
    scene = null;
  }

  document.documentElement.classList.add('mox-opening-active');
  root.setAttribute('inert', '');
  document.body.appendChild(overlay);
  try { overlay.focus({ preventScroll: true }); } catch { overlay.focus(); }
  overlay.onclick = finish;
  overlay.addEventListener('wheel', finish, { passive: true });
  window.addEventListener('keydown', skip, true);
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', finish);
  motion?.addEventListener?.('change', finish);
  // A stalled download or unsupported canvas must never hold up the app.
  deadline = window.setTimeout(finish, 1400);
  image.onerror = finish;
  image.onload = () => {
    try { scene = createIntroScene(canvas, image, tv); } catch { return finish(); }
    if (!scene) return finish();
    clearTimeout(deadline);
    deadline = window.setTimeout(finish, INTRO_DURATION + 300);
    const start = performance.now();
    let lastDraw = -Infinity;
    const tick = (time: number) => {
      if (!scene) return;
      const elapsed = Math.max(0, time - start);
      if (elapsed >= INTRO_DURATION) return finish();
      // Cap rendering work on television browsers while preserving the same duration.
      if (!tv || time - lastDraw >= 31) { try { scene.draw(elapsed); } catch { return finish(); } lastDraw = time; }
      const remaining = (INTRO_DURATION - elapsed) / fadeDuration;
      if (remaining < 1) overlay.style.opacity = String(remaining ** 2 * (3 - 2 * remaining));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  image.src = logoUrl;
  if (import.meta.hot) import.meta.hot.dispose(finish);
}
