/** Account-scoped browser cache and durable mutation outbox. Guest keys remain unchanged. */
export const CLOUD_CHANGE = "mox-cloud-change";
export const CLOUD_HYDRATED = "mox-cloud-hydrated";
let owner: string | null = null;
export const accountOwner = () => owner;
export const accountKey = (key: string, user = owner) => user ? `${key}:account:${user}` : key;
export const profileDataKey = (base: string, profile: string, user = owner) =>
  accountKey(profile === "default" ? base : `${base}:profile:${profile}`, user);
export const setAccountOwner = (user: string | null) => { owner = user; };
export type CloudOperation = {
  kind: "profile" | "favorite" | "progress" | "progress-title";
  profile: string;
  key: string;
  value: Record<string, unknown> | null;
};
export type PendingOperation = CloudOperation & { token: string };
const OUTBOX = "mox.cloud-outbox.v1";
let sequence = 0;
export function pendingOperations(user: string): PendingOperation[] {
  try { const value = JSON.parse(localStorage.getItem(accountKey(OUTBOX, user)) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
export function queueCloud(operation: CloudOperation) {
  if (!owner) return;
  const pending = pendingOperations(owner);
  const token = `${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2)}`;
  const next = pending.filter(p => !(p.kind === operation.kind && p.profile === operation.profile && p.key === operation.key)
    && !(operation.kind === "profile" && operation.value === null && p.profile === operation.profile)
    && !(operation.kind === "progress-title" && p.kind === "progress" && p.profile === operation.profile
      && (p.key === `resume:${operation.key}` || p.key.startsWith(`episode:${operation.key}:`))));
  localStorage.setItem(accountKey(OUTBOX, owner), JSON.stringify([...next, { ...operation, token }]));
  window.dispatchEvent(new Event(CLOUD_CHANGE));
}
export function acknowledgeCloud(user: string, token: string) {
  localStorage.setItem(accountKey(OUTBOX, user), JSON.stringify(pendingOperations(user).filter(p => p.token !== token)));
}
