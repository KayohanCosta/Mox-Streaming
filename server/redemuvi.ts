import type { IncomingMessage, ServerResponse } from "node:http";

const base = "https://api.redemuvi.lat";
type Movie = { id: number; tmdb_id: number; is_legendado?: number };
type Catalog = { movies: Movie[]; series: { id: number; tmdb_id: number }[] };
type Episode = { episode_id: number; season_num: number; episode_num: number; is_legendado?: number };
type Series = { tmdb_id: number; name: string; seasons: Record<string, Episode[]> };
type Credentials = { username?: string; password?: string };
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const languageOf = (row: Movie | Episode) => Number(row.is_legendado) === 1 ? "en" : "pt";

class ProviderError extends Error {
  constructor(readonly status: number, readonly code: string) { super(code); }
}

// Scope the cache to one dev server and one credential pair. Coalesce concurrent card requests.
function cache<T>(size: number, ttl: number) {
  const entries = new Map<string, { until: number; task: Promise<T> }>();
  return (key: string, load: () => Promise<T>) => {
    const hit = entries.get(key);
    if (hit && hit.until > Date.now()) return hit.task;
    if (entries.size >= size) entries.delete(entries.keys().next().value!);
    const task = load().catch(error => {
      if (entries.get(key)?.task === task) entries.delete(key);
      throw error;
    });
    entries.set(key, { until: Date.now() + ttl, task });
    return task;
  };
}

export function createRedeMuvi({ username, password }: Credentials, request = fetch) {
  const configured = Boolean(username && password);
  const catalogCache = cache<Catalog>(1, 600_000);
  const episodesCache = cache<Episode[]>(64, 600_000);
  const playbackCache = cache<string>(128, 300_000);
  const requests: number[] = [];

  async function catalogJSON<T>(endpoint: string, params: Record<string, string>): Promise<T> {
    const url = new URL("/api/catalog/" + endpoint, base);
    url.search = new URLSearchParams({ username: username!, password: password!, ...params }).toString();
    const res = await request(url, { redirect: "error", signal: AbortSignal.timeout(12000) });
    if (res.status === 401 || res.status === 403) throw new ProviderError(403, "access_denied");
    if (!res.ok) throw new ProviderError(res.status === 429 ? 429 : 502, "catalog_unavailable");
    return res.json() as Promise<T>;
  }

  function catalog() {
    return catalogCache("all", async () => {
      const data = await catalogJSON<Catalog>("tmdb-ids", { type: "all", format: "full" });
      if (!Array.isArray(data.movies) || !Array.isArray(data.series)) throw new ProviderError(502, "catalog_unavailable");
      return data;
    });
  }

  function episodes(id: number) {
    return episodesCache(String(id), async () => {
      const info = await catalogJSON<Series>("series-episodes", { tmdb_id: String(id) });
      if (Number(info.tmdb_id) !== id || !info.seasons) throw new ProviderError(502, "catalog_unavailable");
      return Object.values(info.seasons).flat().filter(e =>
        [e.season_num, e.episode_num, e.episode_id].every(n => positive(Number(n))));
    });
  }

  function playback(kind: "movie" | "series", id: number, req: IncomingMessage) {
    return playbackCache(`${req.headers.host}:${kind}:${id}`, async () => {
      const now = Date.now();
      while (requests.length && requests[0] < now - 60_000) requests.shift();
      if (requests.length >= 25) throw new ProviderError(429, "playback_limit");
      requests.push(now);
      const auth = [username!, password!].map(encodeURIComponent).join("/");
      const headers = new Headers();
      for (const key of ["referer", "origin", "user-agent"]) {
        const value = req.headers[key];
        if (typeof value === "string") headers.set(key, value);
      }
      // Only resolve the provider's signed redirect. The browser streams directly from its CDN.
      const response = await request(`${base}/${kind}/${auth}/${id}.mp4`, {
        headers, redirect: "manual", signal: AbortSignal.timeout(12000),
      });
      await response.body?.cancel();
      if (response.status === 401 || response.status === 403) throw new ProviderError(403, "access_denied");
      const location = response.headers.get("location");
      if (response.status !== 302 || !location) throw new ProviderError(response.status === 429 ? 429 : 502, "stream_unavailable");
      const cdn = new URL(location);
      if (cdn.protocol !== "https:" || cdn.username || cdn.password || cdn.href.includes(auth) ||
          cdn.searchParams.has("username") || cdn.searchParams.has("password") ||
          decodeURIComponent(cdn.href).includes(password!)) throw new ProviderError(502, "invalid_redirect");
      return cdn.href;
    });
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const send = (status: number, body: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method !== "GET") throw new ProviderError(405, "method_not_allowed");
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || "") ||
          (req.headers["sec-fetch-site"] && !["same-origin", "none"].includes(req.headers["sec-fetch-site"])) ||
          (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) {
        throw new ProviderError(403, "local_only");
      }
      const { pathname, searchParams } = new URL(req.url || "/", "http://localhost");
      if (pathname === "/status") return send(200, { configured });
      if (!configured) throw new ProviderError(503, "redemuvi_not_configured");
      const match = /^\/v1\/(availability|tmdb)\/(movie|tv)\/(\d+)(?:\/season\/(\d+)\/episode\/(\d+))?(?:\/(episodes|stream))?$/.exec(pathname);
      if (!match) throw new ProviderError(404, "unknown_route");
      const [, action, type, rawId, rawSeason, rawEpisode, suffix] = match;
      const id = Number(rawId), season = Number(rawSeason), episode = Number(rawEpisode);
      const tv = type === "tv";
      if (!positive(id) || (rawSeason && (!tv || !positive(season) || !positive(episode))) ||
          (action === "availability" && suffix) ||
          (action === "tmdb" && (tv ? suffix !== (rawSeason ? "stream" : "episodes") : suffix === "episodes"))) {
        throw new ProviderError(400, "invalid_request");
      }
      const data = await catalog();
      const movies = tv ? [] : data.movies.filter(row => Number(row.tmdb_id) === id && positive(Number(row.id)));
      const known = tv ? data.series.some(row => Number(row.tmdb_id) === id) : movies.length > 0;
      const list = tv && known && (rawSeason || suffix === "episodes") ? await episodes(id) : [];
      const matches = list.filter(e => Number(e.season_num) === season && Number(e.episode_num) === episode);
      const available = known && (!rawSeason || matches.length > 0);
      if (action === "availability") return send(200, {
        tmdb_id: id, type, status: available ? "available" : "upcoming", ...(rawSeason && { season, episode }),
      });
      if (!available) throw new ProviderError(404, "tmdb_not_mapped");
      if (suffix === "episodes") return send(200, {
        tmdb_id: id, title: "", numbering: "season",
        episodes: list.map(e => ({ season: Number(e.season_num), episode: Number(e.episode_num), language: languageOf(e), page_url: "" })),
      });
      if (suffix !== "stream") return send(200, {
        tmdb_id: id, languages: [...new Set(movies.map(languageOf))].map(lang => ({
          id: lang, available: true, label: lang === "en" ? "Original (Legendado)" : "Dublado",
          version: lang === "en" ? "legendado" : "dublado", audio_language: lang === "en" ? "original" : "pt",
        })),
      });
      const language = searchParams.get("language") || "pt";
      if (!["pt", "en"].includes(language)) throw new ProviderError(400, "invalid_language");
      const rows = tv ? matches : movies;
      const row = rows.find(r => languageOf(r) === language) || (rows.length === 1 ? rows[0] : undefined);
      if (!row) throw new ProviderError(404, "language_unavailable");
      const streamId = Number("episode_id" in row ? row.episode_id : row.id);
      const target = await playback(tv ? "series" : "movie", streamId, req);
      res.writeHead(302, { Location: target });
      res.end();
    } catch (err) {
      const error = err instanceof ProviderError ? err : new ProviderError(502, "catalog_unavailable");
      send(error.status, { error: { code: error.code, message: "RedeMuvi indisponível. Confira a configuração do serviço." } });
    }
  };
}
