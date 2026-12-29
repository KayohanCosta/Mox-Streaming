import type { IncomingMessage, ServerResponse } from "node:http";

const providerOrigin = "https://diretoflix-br.marcosgspires04.workers.dev";
const maxResponseBytes = 512 * 1024;
const titleId = "(?:tt[0-9]{1,12}|tmdb:[0-9]{1,12})";
const moviePath = new RegExp("^/stream/movie/(" + titleId + ")\\.json$");
const seriesPath = new RegExp("^/stream/series/(" + titleId + ":[0-9]{1,4}:[1-9][0-9]{0,5})\\.json$");

type StreamRecord = Record<string, unknown>;
type BlockedSource = { name: string; reason: "headers_required" | "not_web_ready" | "external_only" | "invalid_url" };
export type AddonCatalogResponse = { streams: StreamRecord[]; blocked: BlockedSource[] };

function record(value: unknown): StreamRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as StreamRecord : null;
}
const stringField = (value: unknown, limit = 1000) => typeof value === "string" ? value.slice(0, limit) : undefined;

export function classifyAddonStreams(value: unknown): AddonCatalogResponse {
  const response = record(value);
  if (!Array.isArray(response?.streams)) throw new Error("invalid_response");
  const streams: StreamRecord[] = [];
  const blocked: BlockedSource[] = [];
  for (const item of response.streams.slice(0, 80)) {
    const stream = record(item);
    if (!stream) continue;
    const name = stringField(stream.name, 100) || "Fonte do addon";
    const behavior = record(stream.behaviorHints);
    const headers = record(behavior?.proxyHeaders);
    let reason: BlockedSource["reason"] | undefined;
    if (headers && Object.keys(headers).length > 0) reason = "headers_required";
    else if (behavior?.notWebReady) reason = "not_web_ready";
    else if (stream.externalUrl || stream.infoHash) reason = "external_only";
    else {
      try {
        const url = new URL(String(stream.url || ""));
        if (url.protocol !== "https:" || url.username || url.password) reason = "invalid_url";
      } catch { reason = "invalid_url"; }
    }
    if (reason) { blocked.push({ name, reason }); continue; }
    // Only public metadata and direct sources. Never pass on credentials, provider-specific headers,
    // executable fields or inaccessible source URLs. Actual playback stays browser-side.
    streams.push({
      name, url: stringField(stream.url, 4096), title: stringField(stream.title),
      description: stringField(stream.description), quality: typeof stream.quality === "number" ? stream.quality : stringField(stream.quality, 40),
      language: stringField(stream.language, 40), audioLanguage: stringField(stream.audioLanguage, 40),
    });
  }
  return { streams, blocked };
}

class AddonError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

async function readLimitedJson(response: Response): Promise<unknown> {
  if (!response.body) throw new AddonError(502, "invalid_response");
  const length = Number(response.headers.get("content-length"));
  if (length > maxResponseBytes) throw new AddonError(502, "response_too_large");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, data = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxResponseBytes) throw new AddonError(502, "response_too_large");
      data += decoder.decode(value, { stream: true });
    }
    return JSON.parse(data + decoder.decode());
  } finally { await reader.cancel().catch(() => {}); }
}

/** Fixed-origin Stremio protocol client for public addon metadata, not a media proxy. */
export function createDiretoflixMiddleware(manifest: string | undefined, request = fetch) {
  const configured = manifest === providerOrigin + "/manifest.json";
  const cache = new Map<string, { until: number; task: Promise<AddonCatalogResponse> }>();
  let inflight = 0;
  const recent: number[] = [];

  function lookup(path: string, refresh = false) {
    const hit = cache.get(path);
    if (!refresh && hit && hit.until > Date.now()) return hit.task;
    if (inflight >= 6) throw new AddonError(429, "busy");
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    inflight++;
    const task = (async () => {
      const response = await request(new URL(path, providerOrigin), {
        method: "GET", redirect: "error", signal: AbortSignal.timeout(22000),
        headers: { Accept: "application/json", "User-Agent": "MOX-Streaming/1.0 (Stremio protocol metadata client)" },
      });
      if (!response.ok) throw new AddonError(response.status === 429 ? 429 : response.status === 401 || response.status === 403 ? 403 : 502, "addon_unavailable");
      return classifyAddonStreams(await readLimitedJson(response));
    })().catch(error => { cache.delete(path); throw error; }).finally(() => { inflight--; });
    cache.set(path, { until: Date.now() + 60_000, task });
    return task;
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    const json = (status: number, body: unknown) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(JSON.stringify(body));
    };
    if (!configured) return json(503, { error: "addon_not_configured" });
    if (req.method !== "GET") return json(405, { error: "method_not_allowed" });
    const raw = req.url || "";
    const refresh = raw.endsWith("?refresh=1");
    const path = refresh ? raw.slice(0,-10) : raw;
    if (!moviePath.test(path) && !seriesPath.test(path)) return json(400, { error: "invalid_resource" });
    const now = Date.now();
    while (recent.length && now - recent[0] > 60_000) recent.shift();
    if (recent.length >= 100) return json(429, { error: "rate_limited" });
    recent.push(now);
    try { return json(200, await lookup(path, refresh)); }
    catch (error) { return json(error instanceof AddonError ? error.status : 502, { error: error instanceof AddonError ? error.code : "addon_unavailable" }); }
  };
}
