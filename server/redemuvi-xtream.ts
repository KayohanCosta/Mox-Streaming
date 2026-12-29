import { once } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";

const XTREAM_HOST = "https://api.redemuviapi.lat";
const CACHE_TTL = 10 * 60_000;
const POSITIVE_INT = (value: number) => Number.isSafeInteger(value) && value > 0;

type XtreamRow = Record<string, unknown>;
type Lookup = { title: string; originalTitle?: string; year: string };

class ProviderError extends Error {
  constructor(readonly status: number, readonly code: string, message = code) {
    super(message);
  }
}

export interface RedeMuviXtreamConfig {
  username?: string;
  password?: string;
  fetchImpl?: typeof fetch;
}

function normalizeTitle(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titleAndYear(value: string, explicitYear?: unknown) {
  const yearValue = typeof explicitYear === "string" || typeof explicitYear === "number"
    ? String(explicitYear)
    : "";
  const yearMatch = /\b(19\d{2}|20\d{2})\b/.exec(yearValue) ??
    /(?:\(\s*(19\d{2}|20\d{2})\s*\)|\s+(19\d{2}|20\d{2}))\s*$/.exec(value);
  const year = yearMatch?.[1] ?? yearMatch?.[2];
  const title = year
    ? value.replace(new RegExp(`\\(?\\s*${year}\\s*\\)?`, "g"), " ")
    : value;
  return { title: normalizeTitle(title), year };
}

function readLookup(params: URLSearchParams): Lookup {
  const title = params.get("title")?.trim() ?? "";
  const year = params.get("year")?.trim() ?? "";
  if (!title || title.length > 200 || !/^\d{4}$/.test(year)) {
    throw new ProviderError(400, "invalid_request", "Título e ano do TMDB são obrigatórios.");
  }
  const originalTitle = params.get("original_title")?.trim().slice(0, 200) || undefined;
  return { title, originalTitle, year };
}

function matchCatalogRows(rows: XtreamRow[], lookup: Lookup, idKey: string): XtreamRow[] {
  const wantedTitles = [lookup.title, lookup.originalTitle].filter((value): value is string => Boolean(value))
    .map(normalizeTitle);
  return rows.filter(row => {
    const rawName = typeof row.name === "string" ? row.name : "";
    if (!rawName) return false;
    const candidate = titleAndYear(rawName, row.year ?? row.releaseDate);
    if (candidate.year && candidate.year !== lookup.year) return false;
    const exactName = normalizeTitle(rawName);
    if (!wantedTitles.includes(candidate.title) &&
        !wantedTitles.includes(exactName)) return false;
    return POSITIVE_INT(Number(row[idKey]));
  });
}

function queryForStream(kind: "movie" | "series", id: number, extension: string, tmdbId: number, lookup: Lookup) {
  const query = new URLSearchParams({
    tmdb_id: String(tmdbId),
    title: lookup.title,
    year: lookup.year,
  });
  if (lookup.originalTitle) query.set("original_title", lookup.originalTitle);
  return `/stream/${kind}/${id}?ext=${encodeURIComponent(extension)}&${query.toString()}`;
}

function extensionFor(row: XtreamRow): string {
  const value = typeof row.container_extension === "string" ? row.container_extension.toLowerCase() : "mp4";
  return /^[a-z0-9]{1,8}$/.test(value) ? value : "mp4";
}

function streamFormat(extension: string): "hls" | "mp4" {
  return extension === "m3u8" ? "hls" : "mp4";
}

function validRows(value: unknown): XtreamRow[] {
  if (!Array.isArray(value)) throw new ProviderError(502, "catalog_unavailable");
  return value.filter(row => row && typeof row === "object" && !Array.isArray(row)) as XtreamRow[];
}

function asRecord(value: unknown): XtreamRow | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as XtreamRow : null;
}

export function resolveUpstreamPath(pathname: string, searchParams: URLSearchParams): string | null {
  if (pathname === "/status") return pathname;
  const match = /^\/(movie|tv)\/(\d+)(?:\/s(\d+)\/e(\d+))?$/.exec(pathname);
  if (match && !(match[1] === "movie" && match[3]) &&
      POSITIVE_INT(Number(match[2])) &&
      (!match[3] || [match[3], match[4]].every(value => POSITIVE_INT(Number(value))))) {
    try {
      readLookup(searchParams);
      return pathname;
    } catch {
      return null;
    }
  }
  return null;
}

export function createRedeMuviXtreamClient(config: RedeMuviXtreamConfig) {
  const username = config.username?.trim() ?? "";
  const password = config.password ?? "";
  const configured = Boolean(username && password);
  const doFetch = config.fetchImpl ?? fetch;
  const cache = new Map<string, { expires: number; value: unknown }>();
  const inFlight = new Map<string, Promise<unknown>>();

  async function action<T>(name: string, params: Record<string, string> = {}): Promise<T> {
    if (!configured) {
      throw new ProviderError(503, "redemuvi_not_configured", "Configure REDEMUVI_XTREAM_USERNAME e REDEMUVI_XTREAM_PASSWORD no servidor.");
    }
    const key = `${name}:${JSON.stringify(params)}`;
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const pending = inFlight.get(key);
    if (pending) return pending as Promise<T>;

    const task = (async () => {
      const url = new URL("/player_api.php", XTREAM_HOST);
      url.search = new URLSearchParams({ username, password, action: name, ...params }).toString();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      let response: Response;
      try {
        response = await doFetch(url, {
          method: "GET",
          redirect: "error",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
      } catch {
        throw new ProviderError(502, "upstream_unavailable");
      } finally {
        clearTimeout(timer);
      }
      if (response.status === 401 || response.status === 403) {
        throw new ProviderError(403, "access_denied");
      }
      if (!response.ok) {
        throw new ProviderError(response.status === 429 ? 429 : 502, "catalog_unavailable");
      }
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new ProviderError(502, "invalid_upstream_response");
      }
      const auth = asRecord(data)?.user_info;
      if (asRecord(auth)?.auth !== undefined && Number(asRecord(auth)?.auth) !== 1) {
        throw new ProviderError(403, "access_denied");
      }
      if (asRecord(data)?.error) throw new ProviderError(502, "catalog_unavailable");
      if (cache.size >= 64) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: Date.now() + CACHE_TTL, value: data });
      return data as T;
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  async function vodRows(): Promise<XtreamRow[]> {
    return validRows(await action<unknown>("get_vod_streams"));
  }

  async function seriesRows(): Promise<XtreamRow[]> {
    return validRows(await action<unknown>("get_series"));
  }

  async function seriesInfo(seriesId: number): Promise<XtreamRow> {
    const info = asRecord(await action<unknown>("get_series_info", { series_id: String(seriesId) }));
    if (!info || !asRecord(info.episodes)) throw new ProviderError(404, "not_found");
    return info;
  }

  async function getSeries(lookup: Lookup) {
    const row = matchCatalogRows(await seriesRows(), lookup, "series_id")[0];
    if (!row) throw new ProviderError(404, "not_found", "Série não encontrada no catálogo.");
    const id = Number(row.series_id);
    return { row, id, info: await seriesInfo(id) };
  }

  function movieStreams(tmdbId: number, rows: XtreamRow[], lookup: Lookup) {
    return rows.map(row => {
      const id = Number(row.stream_id);
      const extension = extensionFor(row);
      return {
        url: queryForStream("movie", id, extension, tmdbId, lookup),
        format: streamFormat(extension),
        name: "RedeMuvi",
        language: "pt",
        isEmbed: false,
      };
    });
  }

  function seriesSeasons(info: XtreamRow) {
    const episodes = asRecord(info.episodes) ?? {};
    return Object.entries(episodes).map(([seasonKey, value]) => {
      const seasonNumber = Number(seasonKey);
      const seasonEpisodes = Array.isArray(value) ? value as XtreamRow[] : [];
      return {
        season_number: seasonNumber,
        episodes: seasonEpisodes.filter(episode => POSITIVE_INT(Number(episode.episode_num)))
          .map(episode => ({ episode_number: Number(episode.episode_num), lang: "pt" })),
      };
    }).filter(season => POSITIVE_INT(season.season_number));
  }

  async function requestJSON(pathWithQuery: string): Promise<{ status: number; data: unknown }> {
    const url = new URL(pathWithQuery, "http://localhost");
    const match = /^\/(movie|tv)\/(\d+)(?:\/s(\d+)\/e(\d+))?$/.exec(url.pathname);
    if (!match) throw new ProviderError(400, "invalid_request");
    const tmdbId = Number(match[2]);
    if (!POSITIVE_INT(tmdbId)) throw new ProviderError(400, "invalid_request");
    const lookup = readLookup(url.searchParams);

    if (match[1] === "movie") {
      const rows = matchCatalogRows(await vodRows(), lookup, "stream_id");
      const streams = movieStreams(tmdbId, rows, lookup);
      return { status: 200, data: { data: { tmdb_id: tmdbId, title: lookup.title }, streams } };
    }

    const { row, id: seriesId, info } = await getSeries(lookup);
    if (!match[3]) {
      return {
        status: 200,
        data: {
          data: { tmdb_id: tmdbId, title: String(row.name ?? lookup.title), seasons: seriesSeasons(info) },
          streams: [],
        },
      };
    }

    const season = Number(match[3]);
    const episodeNumber = Number(match[4]);
    if (![season, episodeNumber].every(POSITIVE_INT)) throw new ProviderError(400, "invalid_request");
    const bySeason = asRecord(info.episodes) ?? {};
    const episodeRows = Array.isArray(bySeason[String(season)]) ? bySeason[String(season)] as XtreamRow[] : [];
    const streams = episodeRows.filter(episode =>
      Number(episode.episode_num) === episodeNumber && POSITIVE_INT(Number(episode.id)))
      .map(episode => {
        const id = Number(episode.id);
        const extension = extensionFor(episode);
        return {
          url: queryForStream("series", id, extension, tmdbId, lookup),
          format: streamFormat(extension),
          name: "RedeMuvi",
          language: "pt",
          isEmbed: false,
        };
      });
    if (!streams.length) throw new ProviderError(404, "not_found", "Episódio não encontrado no catálogo.");
    return { status: 200, data: { data: { tmdb_id: tmdbId, season, episode: episodeNumber }, streams } };
  }

  async function proxyStream(pathWithQuery: string, range?: string): Promise<Response> {
    if (!configured) throw new ProviderError(503, "redemuvi_not_configured");
    const url = new URL(pathWithQuery, "http://localhost");
    const match = /^\/stream\/(movie|series)\/(\d+)$/.exec(url.pathname);
    const id = Number(match?.[2]);
    const extension = url.searchParams.get("ext") ?? "";
    const tmdbId = Number(url.searchParams.get("tmdb_id"));
    if (!match || !POSITIVE_INT(id) || !POSITIVE_INT(tmdbId) || !/^[a-z0-9]{1,8}$/i.test(extension)) {
      throw new ProviderError(400, "invalid_request");
    }
    const lookup = readLookup(url.searchParams);
    if (match[1] === "movie") {
      const rows = matchCatalogRows(await vodRows(), lookup, "stream_id");
      if (!rows.some(row => Number(row.stream_id) === id && extensionFor(row) === extension)) {
        throw new ProviderError(404, "not_found");
      }
    } else {
      const { info } = await getSeries(lookup);
      const episodeRows = Object.values(asRecord(info.episodes) ?? {}).flatMap(value =>
        Array.isArray(value) ? value as XtreamRow[] : []);
      if (!episodeRows.some(row => Number(row.id) === id && extensionFor(row) === extension)) {
        throw new ProviderError(404, "not_found");
      }
    }
    const category = match[1] === "movie" ? "movie" : "series";
    const upstream = new URL(
      `/${category}/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${id}.${extension}`,
      XTREAM_HOST
    );
    const headers: Record<string, string> = {};
    if (range) headers.Range = range;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120_000);
    try {
      const response = await doFetch(upstream, {
        method: "GET",
        headers,
        redirect: "follow",
        signal: controller.signal,
      });
      if (!response.ok && response.status !== 416) {
        throw new ProviderError(response.status === 429 ? 429 : 502, "stream_unavailable");
      }
      return response;
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError(502, "stream_unavailable");
    } finally {
      clearTimeout(timer);
    }
  }

  return { configured, requestJSON, proxyStream };
}

export async function pipeRedeMuviXtreamStream(response: Response, res: ServerResponse) {
  res.statusCode = response.status;
  for (const name of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const value = response.headers.get(name);
    if (value) res.setHeader(name, value);
  }
  res.setHeader("Cache-Control", "private, no-store");
  if (!response.body) {
    res.end();
    return;
  }
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(value)) await once(res, "drain");
    }
    res.end();
  } catch (error) {
    res.destroy(error instanceof Error ? error : new Error("Stream proxy failed."));
  } finally {
    reader.releaseLock();
  }
}

function sendError(res: ServerResponse, error: unknown) {
  const providerError = error instanceof ProviderError
    ? error
    : new ProviderError(502, "upstream_unavailable");
  res.statusCode = providerError.status;
  res.end(JSON.stringify({
    error: {
      code: providerError.code,
      message: providerError.message,
    },
  }));
}

export function createRedeMuviXtreamMiddleware(config: RedeMuviXtreamConfig) {
  const client = createRedeMuviXtreamClient(config);

  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    try {
      if (req.method !== "GET") throw new ProviderError(405, "method_not_allowed");
      const { pathname, searchParams } = new URL(req.url || "/", "http://localhost");
      if (pathname === "/status") {
        res.statusCode = 200;
        res.end(JSON.stringify({ configured: client.configured }));
        return;
      }
      if (pathname.startsWith("/stream/")) {
        const stream = await client.proxyStream(`${pathname}?${searchParams}`, req.headers.range);
        await pipeRedeMuviXtreamStream(stream, res);
        return;
      }
      if (!resolveUpstreamPath(pathname, searchParams)) throw new ProviderError(400, "invalid_request");
      const result = await client.requestJSON(`${pathname}?${searchParams}`);
      res.statusCode = result.status;
      res.end(JSON.stringify(result.data));
    } catch (error) {
      sendError(res, error);
    }
  };
}
