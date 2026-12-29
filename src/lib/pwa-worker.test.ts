import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

it('requests the PWA manifest with same-origin credentials for protected deployments', () => {
  const html = readFileSync('index.html', 'utf8');
  const link = html.match(/<link\b[^>]*\brel="manifest"[^>]*>/i)?.[0];
  expect(link).toContain('href="/manifest.webmanifest"');
  expect(link).toContain('crossorigin="use-credentials"');
});

function worker(origin = 'https://mox.test') {
  const handlers = new Map<string, (event: unknown) => void>();
  const offline = { offline: true };
  const match = vi.fn().mockResolvedValue(offline);
  const put = vi.fn();
  const fetch = vi.fn().mockRejectedValue(new Error('offline'));
  const caches = { open: vi.fn().mockResolvedValue({ match, put }), keys: vi.fn().mockResolvedValue(['mox-shell-old','unrelated']), delete: vi.fn() };
  const self = { location: { origin }, addEventListener: (name: string, callback: (event: unknown) => void) => handlers.set(name, callback), clients: { claim: vi.fn() }, skipWaiting: vi.fn() };
  const template = readFileSync('build/pwa-worker.js', 'utf8').replace('__MOX_CACHE__', 'mox-shell-new').replace('__MOX_FILES__', JSON.stringify(['/offline.html','/assets/index-hash.js','/manifest.webmanifest','/favicon.ico','/icons/mox-192.png']));
  class StaticRequest { constructor(public url: string, public options: object) {} }
  runInNewContext(template, { self, caches, fetch, URL, Request: StaticRequest, Response: { error: () => null } });
  const request = (path: string, extras = {}) => ({ url: `${origin}${path}`, method: 'GET', mode: 'cors', destination: 'script', headers: { has: () => false }, ...extras });
  function dispatch(req: object) { const respondWith = vi.fn(); handlers.get('fetch')!({ request: req, respondWith }); return respondWith; }
  return { handlers, dispatch, request, fetch, match, put, caches, self, offline };
}

it('never handles API, stream, HLS, authentication, range, or third-party requests', () => {
  const w = worker();
  for (const path of ['/api/catalog', '/api/auth', '/stream/movie/278', '/redecanais/video.m3u8', '/iptv/stream.ts', '/addon-local/catalog', '/auth/callback', '/assets/index-hash.js?token=abc']) expect(w.dispatch(w.request(path))).not.toHaveBeenCalled();
  expect(w.dispatch(w.request('/assets/index-hash.js', { headers: { has: (name: string) => name === 'range' } }))).not.toHaveBeenCalled();
  expect(w.dispatch(w.request('/assets/index-hash.js', { destination: 'video' }))).not.toHaveBeenCalled();
  expect(w.dispatch(w.request('/assets/index-hash.js', { url: 'https://external.test/assets/index-hash.js' }))).not.toHaveBeenCalled();
  expect(w.put).not.toHaveBeenCalled();
});
it('uses the network first for app routes, with a friendly offline fallback', async () => {
  const w = worker();
  const request = w.request('/details/movie/278', { mode: 'navigate', destination: 'document' });
  const event = w.dispatch(request);
  expect(w.fetch).toHaveBeenCalledWith(request, { cache: 'no-store' });
  expect(await event.mock.calls[0][0]).toBe(w.offline);
  expect(w.match).toHaveBeenCalledWith('/offline.html');
  expect(w.put).not.toHaveBeenCalled();
});
it('serves only exact precached static paths and clears only older MOX caches', async () => {
  const w = worker();
  await w.dispatch(w.request('/assets/index-hash.js')).mock.calls[0][0];
  expect(w.match).toHaveBeenCalledWith('/assets/index-hash.js');
  const waitUntil = vi.fn();
  w.handlers.get('activate')!({ waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(w.caches.delete).toHaveBeenCalledExactlyOnceWith('mox-shell-old');
  expect(w.self.clients.claim).toHaveBeenCalledOnce();
});
it('precaches only the declared shell using anonymous requests and waits for an explicit update', async () => {
  const w = worker();
  w.fetch.mockResolvedValue({ ok: true, redirected: false, headers: { get: () => 'application/javascript' } });
  const waitUntil = vi.fn();
  w.handlers.get('install')!({ waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(w.fetch.mock.calls.map(([request]) => request.url)).toEqual(['/offline.html','/assets/index-hash.js','/manifest.webmanifest','/favicon.ico','/icons/mox-192.png']);
  expect(w.fetch.mock.calls.every(([request]) => request.options.credentials === 'omit')).toBe(true);
  expect(w.put).toHaveBeenCalledTimes(5);
  expect(w.self.skipWaiting).not.toHaveBeenCalled();
  w.handlers.get('message')!({ data: { type: 'MOX_UPDATE' }, waitUntil });
  expect(w.self.skipWaiting).toHaveBeenCalledOnce();
});

it('does not precache the authenticated shell on generated Vercel deployment URLs', async () => {
  const w = worker('https://mox-streaming-abc.vercel.app');
  const waitUntil = vi.fn();
  w.handlers.get('install')!({ waitUntil });
  expect(w.self.skipWaiting).toHaveBeenCalledOnce();
  expect(w.fetch).not.toHaveBeenCalled();
  expect(w.put).not.toHaveBeenCalled();
  w.caches.keys.mockResolvedValue(['mox-shell-old', 'mox-shell-new', 'unrelated']);
  w.handlers.get('activate')!({ waitUntil });
  await waitUntil.mock.calls[1][0];
  expect(w.caches.delete.mock.calls).toEqual([['mox-shell-old'], ['mox-shell-new']]);
});

it('fetches protected preview assets with same-origin credentials and no redirect or cache', async () => {
  const w = worker('https://mox-streaming-abc.vercel.app');
  w.fetch.mockResolvedValue({ ok: true });
  for (const [path, destination] of [['/manifest.webmanifest', 'manifest'], ['/favicon.ico', 'image'], ['/icons/mox-192.png', 'image'], ['/assets/index-hash.js', 'script']]) {
    const request = w.request(path, { destination });
    await w.dispatch(request).mock.calls[0][0];
    expect(w.fetch).toHaveBeenLastCalledWith(request, { credentials: 'same-origin', cache: 'no-store', redirect: 'error' });
  }
  expect(w.dispatch(w.request('/details/movie/278', { mode: 'navigate', destination: 'document' }))).not.toHaveBeenCalled();
  expect(w.dispatch(w.request('/api/stream'))).not.toHaveBeenCalled();
  expect(w.dispatch(w.request('/assets/index-hash.js', { url: 'https://external.test/assets/index-hash.js' }))).not.toHaveBeenCalled();
  expect(w.put).not.toHaveBeenCalled();
  expect(w.match).not.toHaveBeenCalled();
});

it('keeps the offline shell on the fixed public production domain', async () => {
  const w = worker('https://mox-streaming.vercel.app');
  w.fetch.mockResolvedValue({ ok: true, redirected: false, headers: { get: () => 'application/javascript' } });
  const waitUntil = vi.fn();
  w.handlers.get('install')!({ waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(w.put).toHaveBeenCalledTimes(5);
  expect(w.self.skipWaiting).not.toHaveBeenCalled();
});
