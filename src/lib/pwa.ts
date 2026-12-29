export interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
type PwaState = { prompt: InstallPrompt | null; installed: boolean; update: ServiceWorker | null; online: boolean };
let state: PwaState = {
  prompt: null, installed: false, update: null, online: true,
};
const listeners = new Set<() => void>();
let initialized = false;
let registration: ServiceWorkerRegistration | undefined;
let updating = false;
function publish(values: Partial<PwaState>) { state = { ...state, ...values }; listeners.forEach(listener => listener()); }
export function subscribePwa(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function getPwaState() { return state; }
function standalone() { return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone); }

export function startPwa() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  publish({ installed: standalone(), online: navigator.onLine });
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); publish({ prompt: event as InstallPrompt }); });
  window.addEventListener('appinstalled', () => publish({ installed: true, prompt: null }));
  window.addEventListener('online', () => { publish({ online: true }); void registration?.update().catch(() => {}); });
  window.addEventListener('offline', () => publish({ online: false }));
  // Never register a production service worker on Vite's HMR server.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { publish({ update: null }); if (updating) { updating = false; window.location.reload(); } });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    registration = reg;
    const check = () => { if (reg.waiting && navigator.serviceWorker.controller) publish({ update: reg.waiting }); };
    const watchInstalling = () => { check(); reg.installing?.addEventListener('statechange', check); };
    watchInstalling();
    reg.addEventListener('updatefound', watchInstalling);
    const checkForUpdate = () => { if (document.visibilityState === 'visible' && navigator.onLine) void reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('focus', checkForUpdate);
    void reg.update().catch(() => {});
  }).catch(error => console.warn('MOX: instalação offline indisponível.', error));
}

export async function installMox() {
  const prompt = state.prompt;
  if (!prompt) return false;
  try { await prompt.prompt(); const choice = await prompt.userChoice; publish({ prompt: null, installed: choice.outcome === 'accepted' || standalone() }); return choice.outcome === 'accepted'; }
  catch { publish({ prompt: null }); return false; }
}
export function updateMox() { if (state.update) { updating = true; state.update.postMessage({ type: 'MOX_UPDATE' }); publish({ update: null }); } }
