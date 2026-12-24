/**
 * MOX payments (Supabase Edge Function).
 *  POST /checkout  → exige login; cria o pedido e devolve o link de pagamento da InfinitePay.
 *  POST /webhook   → a InfinitePay avisa; confirmamos com /payment_check antes de liberar a conta.
 * Segredo/config: INFINITEPAY_HANDLE (InfinitePay Tag). A service role vem do próprio Supabase.
 * Os valores são definidos AQUI: o navegador só envia plano e tipo de cobrança.
 */
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const HANDLE = (Deno.env.get('INFINITEPAY_HANDLE') ?? '').trim().replace(/^\$/, '');
const EXTRA_ORIGINS = (Deno.env.get('MOX_ALLOWED_ORIGINS') ?? '').split(',').map(s => s.trim()).filter(Boolean);
const API = 'https://api.checkout.infinitepay.io';

const PLANS: Record<string, { name: string; cents: number }> = {
  essencial: { name: 'Essencial com anúncios', cents: 1990 },
  premium: { name: 'Premium', cents: 2490 },
  familia: { name: 'Família', cents: 3490 },
};

const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin ?? '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const json = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(origin) } });

const allowedOrigin = (value: string | null) => {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (EXTRA_ORIGINS.includes(u.origin)) return u.origin;
    if (u.protocol === 'https:' && u.hostname.endsWith('.vercel.app')) return u.origin;
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return u.origin;
  } catch { /* invalid */ }
  return null;
};
const isProviderUrl = (value: string) => {
  try { const u = new URL(value); return u.protocol === 'https:' && /(^|\.)infinitepay\.(io|com\.br)$/.test(u.hostname); } catch { return false; }
};
const findUrl = (data: unknown): string | null => {
  if (!data || typeof data !== 'object') return null;
  const o = data as Record<string, unknown>;
  for (const key of ['url', 'link', 'checkout_url', 'payment_url', 'checkoutUrl']) if (typeof o[key] === 'string') return o[key] as string;
  for (const v of Object.values(o)) { const nested = typeof v === 'object' ? findUrl(v) : null; if (nested) return nested; }
  return null;
};

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(15000) });

async function userFromToken(token: string): Promise<string | null> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return null;
  const u = await r.json() as { id?: string };
  return typeof u.id === 'string' ? u.id : null;
}

function addPeriod(from: Date, billing: string) {
  const d = new Date(from);
  d.setUTCMonth(d.getUTCMonth() + (billing === 'annual' ? 12 : 1));
  return d;
}

async function checkout(req: Request, origin: string | null) {
  if (!HANDLE) return json({ error: 'not_configured' }, 503, origin);
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const userId = token ? await userFromToken(token) : null;
  if (!userId) return json({ error: 'unauthorized' }, 401, origin);
  const site = allowedOrigin(req.headers.get('Origin'));
  if (!site) return json({ error: 'origin_not_allowed' }, 403, origin);

  const body = await req.json().catch(() => ({})) as { planId?: string; billing?: string };
  const plan = body.planId ? PLANS[body.planId] : undefined;
  const billing = body.billing === 'annual' ? 'annual' : body.billing === 'monthly' ? 'monthly' : null;
  if (!plan || !billing) return json({ error: 'invalid_request' }, 400, origin);
  const cents = billing === 'annual' ? Math.round(plan.cents * 0.75) * 12 : plan.cents;
  const orderNsu = `mox-${crypto.randomUUID()}`;

  const saved = await db('mox_payment_orders', { method: 'POST', body: JSON.stringify({ order_nsu: orderNsu, user_id: userId, plan_id: body.planId, billing, amount_cents: cents }) });
  if (!saved.ok) return json({ error: 'order_failed' }, 500, origin);

  const upstream = await fetch(`${API}/links`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      handle: HANDLE, order_nsu: orderNsu,
      items: [{ description: `MOX ${plan.name} — ${billing === 'annual' ? 'plano anual' : 'plano mensal'}`, price: cents, quantity: 1 }],
      redirect_url: `${site}/?pagamento=retorno`,
      webhook_url: `${SUPABASE_URL}/functions/v1/mox-payments/webhook`,
    }),
  });
  if (!upstream.ok) return json({ error: 'provider_error' }, 502, origin);
  const url = findUrl(await upstream.json().catch(() => null));
  if (!url || !isProviderUrl(url)) return json({ error: 'provider_error' }, 502, origin);
  return json({ url }, 200, origin);
}

async function webhook(req: Request) {
  const p = await req.json().catch(() => null) as Record<string, unknown> | null;
  const orderNsu = typeof p?.order_nsu === 'string' ? p.order_nsu : '';
  const transactionNsu = typeof p?.transaction_nsu === 'string' ? p.transaction_nsu : '';
  const slug = typeof p?.invoice_slug === 'string' ? p.invoice_slug : '';
  if (!HANDLE || !orderNsu || !transactionNsu || !slug) return json({ error: 'invalid_payload' }, 400, null);

  const found = await db(`mox_payment_orders?order_nsu=eq.${encodeURIComponent(orderNsu)}&select=*`);
  const order = found.ok ? (await found.json() as Array<{ user_id: string; plan_id: string; billing: string; amount_cents: number; status: string }>)[0] : undefined;
  if (!order) return json({ ignored: true }, 200, null);          // pedido desconhecido: nada a fazer
  if (order.status === 'paid') return json({ ok: true }, 200, null); // já processado (idempotente)

  // Nunca confiamos no corpo do webhook: perguntamos à InfinitePay.
  const check = await fetch(`${API}/payment_check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ handle: HANDLE, order_nsu: orderNsu, transaction_nsu: transactionNsu, slug }) });
  const result = check.ok ? await check.json().catch(() => null) as { success?: boolean; paid?: boolean; paid_amount?: number } | null : null;
  if (!result?.success || !result.paid || Number(result.paid_amount) < order.amount_cents) return json({ error: 'not_confirmed' }, 400, null); // 400 = a InfinitePay tenta de novo

  const now = new Date();
  const current = await db(`mox_subscriptions?user_id=eq.${order.user_id}&select=expires_at`);
  const existing = current.ok ? (await current.json() as Array<{ expires_at: string }>)[0] : undefined;
  const base = existing && new Date(existing.expires_at) > now ? new Date(existing.expires_at) : now;
  const sub = await db('mox_subscriptions?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: order.user_id, plan_id: order.plan_id, billing: order.billing, expires_at: addPeriod(base, order.billing).toISOString(), updated_at: now.toISOString() }) });
  if (!sub.ok) return json({ error: 'subscription_failed' }, 500, null);
  await db(`mox_payment_orders?order_nsu=eq.${encodeURIComponent(orderNsu)}`, { method: 'PATCH', body: JSON.stringify({ status: 'paid', transaction_nsu: transactionNsu, paid_at: now.toISOString() }) });
  return json({ ok: true }, 200, null);
}

Deno.serve(async req => {
  const origin = allowedOrigin(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin);
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  try {
    if (route === 'checkout') return await checkout(req, origin);
    if (route === 'webhook') return await webhook(req);
  } catch { return json({ error: 'server_error' }, 500, origin); }
  return json({ error: 'not_found' }, 404, origin);
});
