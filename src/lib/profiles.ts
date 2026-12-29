import { accountKey, accountOwner, profileDataKey, queueCloud } from "./account-storage";
export type ProfilePin = { salt: string; hash: string };
export type Profile = { id: string; name: string; color: number; pin?: ProfilePin; kids?: boolean; avatar?: string };
export const PROFILE_COLORS = ['#9d55f5', '#3983e8', '#e66b63', '#28a993', '#d59b39'];
export const PROFILE_EVENT = 'mox-profile-changed';
const KEY = 'mox.profiles.v1';
const ACTIVE = 'mox.active-profile.v1';
const LAST = 'mox.last-profile.v1';
const DEFAULT: Profile = { id: 'default', name: 'Você', color: 0 };
export function getProfiles(user = accountOwner()): Profile[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(accountKey(KEY,user)) || 'null');
    if (Array.isArray(list)) {
      const valid = list.filter((p): p is Profile => !!p && typeof p.id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(p.id) && typeof p.name === 'string' && !!p.name.trim() && p.name.length <= 24 && Number.isInteger(p.color) && p.color >= 0 && p.color < PROFILE_COLORS.length);
      const clean = valid.map(p => {
        const pin = (p as Profile).pin;
        const ok = !!pin && typeof pin.salt === 'string' && typeof pin.hash === 'string' && /^[a-f0-9]{8,64}$/.test(pin.salt) && /^[a-f0-9]{8,64}$/.test(pin.hash);
        const { pin: _discard, kids, avatar, ...rest } = p as Profile; void _discard;
        const withKids: Profile = kids === true ? { ...rest, kids: true } : rest;
        const base: Profile = typeof avatar === 'string' && /^[a-z]{2,16}$/.test(avatar) ? { ...withKids, avatar } : withKids;
        return ok ? { ...base, pin } : base;
      });
      if (clean.length) return clean.slice(0, 5);
    }
  } catch { /* Use the existing viewer's profile if local storage is unavailable. */ }
  return [DEFAULT];
}
/** Perfil Kids: só catálogo livre/10 anos, sem áreas adultas (TV ao vivo, acervo, categorias abertas). */
export function isKidsProfile() { const id = activeProfileId(); return !!id && getProfiles().some(p => p.id === id && p.kids === true); }
export const KIDS_PATHS = [/^\/$/, /^\/search$/, /^\/details\/(movie|tv)\/\d+$/, /^\/my-list$/, /^\/demo\/teste-mp4$/, /^\/category\/(movies|series|anime|doramas)$/, /^\/profiles$/, /^\/(termos|privacidade|contato)$/];
export const kidsPathAllowed = (pathname: string) => KIDS_PATHS.some(rule => rule.test(pathname));
export function activeProfileId() {
  try { const id = sessionStorage.getItem(accountKey(ACTIVE)); return getProfiles().some(p => p.id === id) ? id : null; }
  catch { return null; }
}
export function lastProfileId() { try { return localStorage.getItem(accountKey(LAST)); } catch { return null; } }
export function profileStorageKey(base: string) {
  const id = activeProfileId();
  return profileDataKey(base,id || 'default');
}
export function selectProfile(id: string) {
  if (!getProfiles().some(p => p.id === id)) throw Error('Perfil não encontrado.');
  sessionStorage.setItem(accountKey(ACTIVE), id);
  try { localStorage.setItem(accountKey(LAST), id); } catch { /* Selection remains in this tab. */ }
  window.dispatchEvent(new Event(PROFILE_EVENT));
}
export function updateProfiles(profiles: Profile[]) {
  if (!profiles.length || profiles.length > 5) throw Error('Você pode ter de 1 a 5 perfis.');
  if (profiles.some(p => !p.name.trim() || p.name.trim().length > 24)) throw Error('Use um nome de até 24 caracteres.');
  const previous = getProfiles();
  const next = profiles.map(p => ({ ...p, name: p.name.trim() }));
  localStorage.setItem(accountKey(KEY), JSON.stringify(next));
  for (const p of next) if (JSON.stringify(previous.find(old => old.id === p.id)) !== JSON.stringify(p))
    queueCloud({kind:"profile", profile:p.id, key:p.id, value:{...p}});
  for (const p of previous) if (!next.some(item=>item.id===p.id))
    queueCloud({kind:"profile",profile:p.id,key:p.id,value:null});
  window.dispatchEvent(new Event(PROFILE_EVENT));
}
export function removeProfile(id: string) {
  const profiles = getProfiles();
  if (profiles.length === 1) throw Error('Mantenha pelo menos um perfil.');
  updateProfiles(profiles.filter(p => p.id !== id));
  const bases = ['watch_progress', 'watch_episode_progress', 'mox.saved.v1'];
  for (const base of bases) localStorage.removeItem(profileDataKey(base,id));
  if (sessionStorage.getItem(accountKey(ACTIVE)) === id) sessionStorage.removeItem(accountKey(ACTIVE));
  window.dispatchEvent(new Event(PROFILE_EVENT));
}

/**
 * Bloqueio por PIN de 4 dígitos. É uma trava de conveniência guardada neste navegador (não é uma conta):
 * impede que outra pessoa abra o perfil sem querer, mas não substitui autenticação de servidor.
 */
export const isValidPin = (value: string) => /^\d{4}$/.test(value);
const hex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
async function digest(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
  } catch { /* Sem WebCrypto (HTTP fora de localhost): usa o resumo simples abaixo. */ }
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}
export async function createPin(pin: string): Promise<ProfilePin> {
  if (!isValidPin(pin)) throw Error('O PIN deve ter 4 números.');
  const salt = typeof crypto !== 'undefined' && crypto.getRandomValues ? hex(crypto.getRandomValues(new Uint8Array(8))) : Math.random().toString(16).slice(2, 18).padEnd(16, '0');
  return { salt, hash: await digest(`${salt}:${pin}`) };
}
export async function verifyPin(profile: Profile, pin: string): Promise<boolean> {
  if (!profile.pin) return true;
  return isValidPin(pin) && (await digest(`${profile.pin.salt}:${pin}`)) === profile.pin.hash;
}
const FAILS = 'mox.pin-fails.v1';
const MAX_FAILS = 5;
const LOCK_MS = 30_000;
type Fails = { count: number; until: number };
function readFails(): Fails { try { const v = JSON.parse(sessionStorage.getItem(accountKey(FAILS)) || 'null'); if (v && Number.isFinite(v.count) && Number.isFinite(v.until)) return v; } catch { /* sem contador */ } return { count: 0, until: 0 }; }
/** Segundos restantes de bloqueio após muitas tentativas erradas (0 = liberado). */
export function pinLockSeconds() { const { until } = readFails(); return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0; }
export function registerPinFailure() {
  const f = readFails(); const count = f.until && f.until <= Date.now() ? 1 : f.count + 1;
  try { sessionStorage.setItem(accountKey(FAILS), JSON.stringify(count >= MAX_FAILS ? { count: 0, until: Date.now() + LOCK_MS } : { count, until: 0 })); } catch { /* só em memória do navegador */ }
}
export function clearPinFailures() { try { sessionStorage.removeItem(accountKey(FAILS)); } catch { /* nada a limpar */ } }
