import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import { setPlan, type PlanId } from './ads';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/** Contas só existem quando o Supabase está configurado no ambiente; sem isso o app segue no modo antigo. */
export const accountsEnabled = Boolean(URL_ && KEY);

/** Link de recuperação de senha: o Supabase manda o usuário de volta com os dados no endereço (#...). Lemos uma vez e limpamos a barra. */
export type RecoveryLink = { accessToken: string; refreshToken: string } | { expired: true } | null;
export function parseRecoveryHash(hash: string): RecoveryLink {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (p.get('type') === 'recovery' && p.get('access_token') && p.get('refresh_token')) return { accessToken: p.get('access_token')!, refreshToken: p.get('refresh_token')! };
  if (p.get('error_code') === 'otp_expired' || (p.get('error') && /expired|invalid/i.test(p.get('error_description') ?? ''))) return { expired: true };
  return null;
}
let recovery: RecoveryLink = typeof window === 'undefined' ? null : parseRecoveryHash(window.location.hash);
if (recovery && typeof window !== 'undefined') window.history.replaceState(null, '', window.location.pathname + window.location.search);
export const getRecovery = () => recovery;
export const clearRecovery = () => { recovery = null; };

let client: SupabaseClient | null = null;
export function getClient(): SupabaseClient | null {
  if (!accountsEnabled) return null;
  client ??= createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  return client;
}

export const ACCOUNT_EVENT = 'mox:account-changed';
export const notifyAccountChanged = () => window.dispatchEvent(new Event(ACCOUNT_EVENT));

export type Subscription = { plan_id: string; billing: string; expires_at: string };
export const isEntitled = (sub: Subscription | null | undefined, now = Date.now()) => !!sub && new Date(sub.expires_at).getTime() > now;

export const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Regra: mínimo 10 caracteres e no máximo 4 iguais em sequência. */
export function passwordIssue(pw: string): string | null {
  if (pw.length < 10) return 'A senha precisa ter pelo menos 10 caracteres.';
  if (/(.)\1{4,}/u.test(pw)) return 'Use no máximo 4 caracteres iguais em sequência.';
  return null;
}

export type CheckoutResult = { url?: string; error?: string };
export async function startCheckout(planId: string, billing: 'monthly' | 'annual', accessToken: string): Promise<CheckoutResult> {
  try {
    const res = await fetch(`${URL_}/functions/v1/mox-payments/checkout`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY!, Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ planId, billing }),
    });
    const data = await res.json().catch(() => ({})) as CheckoutResult;
    return res.ok && data.url ? { url: data.url } : { error: data.error ?? 'provider_error' };
  } catch { return { error: 'network' }; }
}

export type AccountState = { loading: boolean; session: Session | null; subscription: Subscription | null; entitled: boolean; refresh: () => Promise<Subscription | null>; signOut: () => Promise<void> };

/** Sessão + assinatura atuais. Sem Supabase configurado, devolve "liberado" para não travar o modo antigo. */
export function useAccount(): AccountState {
  const [loading, setLoading] = useState(accountsEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const load = useCallback(async (s: Session | null) => {
    const c = getClient();
    if (!c || !s) { setSubscription(null); return null; }
    const { data } = await c.from('mox_subscriptions').select('plan_id,billing,expires_at').maybeSingle();
    const sub = (data as Subscription | null) ?? null;
    // Os anúncios seguem o plano REAL da conta, não um valor guardado no navegador.
    if (isEntitled(sub) && ['essencial', 'premium', 'familia'].includes(sub!.plan_id)) setPlan(sub!.plan_id as PlanId);
    setSubscription(sub); return sub;
  }, []);
  useEffect(() => {
    const c = getClient(); if (!c) return;
    let alive = true;
    c.auth.getSession().then(async ({ data }) => { if (!alive) return; setSession(data.session); await load(data.session); if (alive) setLoading(false); });
    const { data: listener } = c.auth.onAuthStateChange((_e, s) => { setSession(s); void load(s); });
    const onChanged = () => { c.auth.getSession().then(({ data }) => load(data.session)); };
    window.addEventListener(ACCOUNT_EVENT, onChanged);
    return () => { alive = false; listener.subscription.unsubscribe(); window.removeEventListener(ACCOUNT_EVENT, onChanged); };
  }, [load]);
  // Vencimento: no instante em que a assinatura expira (ou ao voltar para a aba) o acesso é reavaliado, sem precisar recarregar.
  useEffect(() => {
    if (!subscription) return;
    const left = new Date(subscription.expires_at).getTime() - Date.now();
    const timer = left > 0 ? setTimeout(() => setNow(Date.now()), Math.min(left + 500, 2_000_000_000)) : undefined;
    const onVisible = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); notifyAccountChanged(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => { if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [subscription]);
  const refresh = useCallback(async () => { const c = getClient(); const { data } = c ? await c.auth.getSession() : { data: { session: null } }; return load(data.session); }, [load]);
  const signOut = useCallback(async () => { await getClient()?.auth.signOut(); setSubscription(null); }, []);
  return { loading, session, subscription, entitled: accountsEnabled ? isEntitled(subscription, now) : true, refresh, signOut };
}
