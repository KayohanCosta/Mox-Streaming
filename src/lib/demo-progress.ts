import { profileStorageKey } from './profiles';

/** Progresso dos vídeos de demonstração (por perfil), para "Continuar assistindo". */
export const DEMO_PROGRESS_EVENT = 'mox:demo-progress';
export type DemoProgress = { currentTime: number; duration: number; completed: boolean; updatedAt: number };
const KEY = 'mox.demo-progress.v1';

function read(): Record<string, DemoProgress> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(profileStorageKey(KEY)) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, DemoProgress> = {};
    for (const [id, v] of Object.entries(raw as Record<string, Partial<DemoProgress>>)) {
      if (/^[a-z0-9-]{1,40}$/.test(id) && v && Number.isFinite(v.currentTime) && Number.isFinite(v.duration) && Number.isFinite(v.updatedAt)) {
        out[id] = { currentTime: Math.max(0, v.currentTime!), duration: Math.max(0, v.duration!), completed: v.completed === true, updatedAt: v.updatedAt! };
      }
    }
    return out;
  } catch { return {}; }
}
function write(data: Record<string, DemoProgress>) {
  try { localStorage.setItem(profileStorageKey(KEY), JSON.stringify(data)); } catch { /* o vídeo segue sem salvar */ }
  window.dispatchEvent(new Event(DEMO_PROGRESS_EVENT));
}

export const getDemoProgress = (id: string): DemoProgress | undefined => read()[id];
export function saveDemoProgress(id: string, p: { currentTime: number; duration: number; completed?: boolean }) {
  if (!Number.isFinite(p.currentTime) || !Number.isFinite(p.duration) || p.duration <= 0) return;
  const completed = p.completed === true || p.currentTime >= p.duration - 5;
  write({ ...read(), [id]: { currentTime: completed ? 0 : p.currentTime, duration: p.duration, completed, updatedAt: Date.now() } });
}
export function removeDemoProgress(id: string) { const data = read(); delete data[id]; write(data); }
export const listDemoProgress = () => Object.entries(read()).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.updatedAt - a.updatedAt);
