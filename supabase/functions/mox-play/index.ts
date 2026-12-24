/**
 * MOX playback gate (Supabase Edge Function).
 *  POST /play    {titleId, deviceId}  → confere assinatura + limite de telas; devolve um link de vídeo com validade curta.
 *  POST /beat    {deviceId}           → sinal de "estou assistindo" (a cada ~30 s); 402 se a assinatura venceu.
 *  POST /stop    {deviceId}           → libera a tela.
 *  GET  /stream?t=<token>             → entrega o vídeo (com Range) se o token é válido E a assinatura ainda vale.
 * A URL real do vídeo (mox_titles.source_url) nunca vai para o navegador.
 */
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SCREENS: Record<string, number> = { essencial: 1, premium: 2, familia: 4 };
const TOKEN_TTL_S = 20 * 60;
const ACTIVE_WINDOW_S = 90;
const enc = new TextEncoder();
const STREAM_BASE = `${SUPABASE_URL}/functions/v1/mox-play/stream`;
const isPlaylistUrl = (u: string) => { try { return /\.m3u8$/i.test(new URL(u).pathname); } catch { return false; } };
const encodeU = (u: string) => b64url(enc.encode(u));
const decodeU = (v: string) => new TextDecoder().decode(fromB64url(v));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, range, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Expose-Headers': 'content-length, content-range, accept-ranges',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function sign(data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(`mox-play:${SERVICE_KEY}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))));
}
const safeEqual = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function makeToken(payload: { tid: string; uid: string; exp: number }) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await sign(body)}`;
}
async function readToken(token: string): Promise<{ tid: string; uid: string; exp: number } | null> {
  const [body, mac] = token.split('.');
  if (!body || !mac || !safeEqual(mac, await sign(body))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as { tid: string; uid: string; exp: number };
    return typeof p.exp === 'number' && p.exp * 1000 > Date.now() ? p : null;
  } catch { return null; }
}

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...init.headers }, signal: AbortSignal.timeout(15000) });
const rows = async <T>(r: Response): Promise<T[]> => (r.ok ? await r.json() as T[] : []);

async function userFromToken(token: string): Promise<string | null> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) return null;
  const u = await r.json() as { id?: string };
  return typeof u.id === 'string' ? u.id : null;
}
async function subscription(userId: string) {
  const [s] = await rows<{ plan_id: string; expires_at: string }>(await db(`mox_subscriptions?user_id=eq.${userId}&select=plan_id,expires_at`));
  return s && new Date(s.expires_at).getTime() > Date.now() ? s : null;
}
const bearer = (req: Request) => (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
const validDevice = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v);

async function play(req: Request) {
  const userId = await userFromToken(bearer(req));
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({})) as { titleId?: string; deviceId?: unknown };
  if (!validDevice(body.deviceId) || typeof body.titleId !== 'string') return json({ error: 'invalid_request' }, 400);
  const [title] = await rows<{ id: string; title: string; attribution: string | null; rating: string; source_url: string }>(await db(`mox_titles?id=eq.${encodeURIComponent(body.titleId)}&select=id,title,attribution,rating,source_url`));
  if (!title) return json({ error: 'not_found' }, 404);
  const sub = await subscription(userId);
  if (!sub) return json({ error: 'subscription_required' }, 402);

  const since = new Date(Date.now() - ACTIVE_WINDOW_S * 1000).toISOString();
  const active = await rows<{ device_id: string }>(await db(`mox_streams?user_id=eq.${userId}&last_seen=gte.${encodeURIComponent(since)}&select=device_id`));
  const others = active.filter(a => a.device_id !== body.deviceId).length;
  const limit = SCREENS[sub.plan_id] ?? 1;
  if (others >= limit) return json({ error: 'screen_limit', limit }, 409);

  const saved = await db('mox_streams?on_conflict=user_id,device_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: userId, device_id: body.deviceId, title_id: title.id, last_seen: new Date().toISOString() }) });
  if (!saved.ok) return json({ error: 'server_error' }, 500);
  const token = await makeToken({ tid: title.id, uid: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S });
  return json({ url: `${STREAM_BASE}${isPlaylistUrl(title.source_url) ? '.m3u8' : ''}?t=${token}`, expiresIn: TOKEN_TTL_S, ads: sub.plan_id === 'essencial', attribution: title.attribution, rating: title.rating });
}

async function beat(req: Request) {
  const userId = await userFromToken(bearer(req));
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({})) as { deviceId?: unknown };
  if (!validDevice(body.deviceId)) return json({ error: 'invalid_request' }, 400);
  if (!(await subscription(userId))) return json({ error: 'subscription_required' }, 402);
  await db(`mox_streams?user_id=eq.${userId}&device_id=eq.${body.deviceId}`, { method: 'PATCH', body: JSON.stringify({ last_seen: new Date().toISOString() }) });
  return json({ ok: true });
}

async function stop(req: Request) {
  const userId = await userFromToken(bearer(req));
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const body = await req.json().catch(() => ({})) as { deviceId?: unknown };
  if (!validDevice(body.deviceId)) return json({ error: 'invalid_request' }, 400);
  await db(`mox_streams?user_id=eq.${userId}&device_id=eq.${body.deviceId}`, { method: 'DELETE' });
  return json({ ok: true });
}

async function stream(req: Request) {
  const url = new URL(req.url);
  const tokenStr = url.searchParams.get('t') ?? '';
  const token = await readToken(tokenStr);
  if (!token) return json({ error: 'link_expired' }, 403);
  // A cada pedido (vídeo, playlist ou trecho) a assinatura é conferida de novo: vencida, nada mais é entregue.
  if (!(await subscription(token.uid))) return json({ error: 'subscription_required' }, 402);
  const [title] = await rows<{ source_url: string }>(await db(`mox_titles?id=eq.${encodeURIComponent(token.tid)}&select=source_url`));
  if (!title) return json({ error: 'not_found' }, 404);

  let target = title.source_url;
  const u = url.searchParams.get('u');
  if (u) { // trecho/playlist filho de um HLS: só aceita o mesmo servidor do título e https
    try { target = decodeU(u); const a = new URL(target), b = new URL(title.source_url); if (a.protocol !== 'https:' || a.host !== b.host) return json({ error: 'not_found' }, 404); }
    catch { return json({ error: 'not_found' }, 404); }
  }
  const headers: Record<string, string> = {};
  const range = req.headers.get('Range'); if (range) headers.Range = range;
  const upstream = await fetch(target, { headers, redirect: 'follow' });
  if (!upstream.ok) return json({ error: 'source_unavailable', status: upstream.status }, 502);

  if (isPlaylistUrl(target)) {
    const wrap = (ref: string) => { const abs = new URL(ref, target).toString(); return `${STREAM_BASE}${isPlaylistUrl(abs) ? '.m3u8' : ''}?t=${tokenStr}&u=${encodeU(abs)}`; };
    const text = await upstream.text();
    const body = text.split(/\r?\n/).map(line => {
      const t = line.trim();
      if (!t) return line;
      return t.startsWith('#') ? line.replace(/URI="([^"]+)"/g, (_m, ref: string) => `URI="${wrap(ref)}"`) : wrap(t);
    }).join('\n');
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'private, no-store', ...cors } });
  }
  const out = new Headers(cors);
  for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified']) { const v = upstream.headers.get(h); if (v) out.set(h, v); }
  if (!out.has('accept-ranges')) out.set('Accept-Ranges', 'bytes');
  out.set('Cache-Control', 'private, no-store');
  return new Response(req.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: out });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop();
  try {
    if ((req.method === 'GET' || req.method === 'HEAD') && (route === 'stream' || route === 'stream.m3u8')) return await stream(req);
    if (req.method === 'POST') {
      if (route === 'play') return await play(req);
      if (route === 'beat') return await beat(req);
      if (route === 'stop') return await stop(req);
    }
  } catch { return json({ error: 'server_error' }, 500); }
  return json({ error: 'not_found' }, 404);
});
