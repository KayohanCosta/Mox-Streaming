import { accountsEnabled, getClient } from './account';

/** Reprodução protegida: o app nunca conhece a URL real do vídeo; pede ao porteiro (mox-play), que confere assinatura e telas. */
const BASE = `${import.meta.env.VITE_SUPABASE_URL as string | undefined}/functions/v1/mox-play`;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const DEVICE_KEY = 'mox.device-id.v1';

export const playbackMessages: Record<string, string> = {
  unauthorized: 'Sua sessão expirou. Entre novamente para assistir.',
  subscription_required: 'Sua assinatura venceu ou não está ativa. Renove para continuar assistindo.',
  screen_limit: 'Você atingiu o limite de telas do seu plano. Pare de assistir em outro aparelho e tente de novo.',
  not_found: 'Este título não está disponível.',
  link_expired: 'O link de reprodução expirou. Tente novamente.',
  network: 'Não foi possível conectar. Confira sua internet e tente novamente.',
};
export class PlaybackError extends Error {
  constructor(public code: string) { super(playbackMessages[code] ?? 'Não foi possível iniciar a reprodução agora.'); }
}

/** Identifica este aparelho/navegador para contar telas ao mesmo tempo. */
export function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) { id = crypto.randomUUID(); localStorage.setItem(DEVICE_KEY, id); }
    return id;
  } catch { return 'sem-armazenamento-' + Math.random().toString(36).slice(2, 12); }
}

async function call<T>(route: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (!accountsEnabled) throw new PlaybackError('unauthorized');
  const { data } = await getClient()!.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new PlaybackError('unauthorized');
  let res: Response;
  try {
    res = await fetch(`${BASE}/${route}`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', apikey: KEY!, Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new PlaybackError('network'); }
  const json = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new PlaybackError(json.error ?? 'server_error');
  return json;
}

export type PlayGrant = { url: string; expiresIn: number; ads: boolean; attribution: string | null; rating?: string };
export const requestPlay = (titleId: string, signal?: AbortSignal) => call<PlayGrant>('play', { titleId, deviceId: deviceId() }, signal);
export const sendBeat = () => call<{ ok: true }>('beat', { deviceId: deviceId() });
export const stopPlayback = () => call<{ ok: true }>('stop', { deviceId: deviceId() }).catch(() => undefined);
