export type StreamFormat = "hls" | "mp4";
export type RedeMuviXtreamLang = "pt" | "es" | "en";

export interface RedeMuviXtreamVariant {
  quality: string;
  url: string;
  format: StreamFormat;
  code?: string;
}

export interface RedeMuviXtreamStream {
  url: string;
  format: StreamFormat;
  name?: string;
  language?: string;
  audioLangs?: string[];
  variants?: RedeMuviXtreamVariant[];
  isEmbed?: boolean;
}

export interface RedeMuviXtreamApiResponse<T = unknown> {
  data?: T;
  streams: RedeMuviXtreamStream[];
  error?: { code?: string; message?: string };
}

export interface RedeMuviXtreamMetadata {
  tmdb_id?: number;
  title?: string;
  seasons?: Array<{
    season_number?: number;
    season?: number;
    episodes?: Array<{
      episode_number?: number;
      episode?: number;
      languages?: string[];
      lang?: string;
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  }>;
  episodes?: Array<{
    season?: number | null;
    season_number?: number | null;
    episode?: number;
    episode_number?: number;
    language?: string;
    lang?: string;
    languages?: string[];
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export interface RedeMuviXtreamLookup {
  title: string;
  originalTitle?: string;
  year?: string;
}

export const redeMuviXtreamAPI = "/api/redemuvi";
export const redeMuviXtreamActive = Boolean(import.meta.env.VITE_REDEMUVI_XTREAM_ACTIVE);

export class RedeMuviXtreamError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "RedeMuviXtreamError";
  }
}

const clientCache = new Map<string, { until: number; value: unknown }>();
const clientInFlight = new Map<string, Promise<unknown>>();
const CLIENT_CACHE_TTL = 180_000;

function readCache<T>(key: string): T | undefined {
  const hit = clientCache.get(key);
  return hit && hit.until > Date.now() ? (hit.value as T) : undefined;
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const cached = readCache<T>(path);
  if (cached) return cached;

  const existing = clientInFlight.get(path);
  if (existing && !signal) return existing as Promise<T>;

  const task = (async () => {
    const res = await fetch(`${redeMuviXtreamAPI}${path}`, {
      method: "GET",
      cache: "no-store",
      signal,
    });
    const body = (await res.json().catch(() => ({}))) as T & {
      error?: { code?: string; message?: string };
    };
    if (!res.ok) {
      const code = body.error?.code || `http_${res.status}`;
      const message =
        body.error?.message ||
        (code === "redemuvi_not_configured"
          ? "Falta configurar usuário e senha Xtream da RedeMuvi no servidor."
          : code === "access_denied"
            ? "A RedeMuvi recusou a autenticação. Confira as credenciais Xtream."
          : res.status === 404
            ? "Conteúdo não encontrado."
            : res.status === 429
              ? "Limite da API atingido. Tente novamente em um minuto."
              : "Não foi possível carregar o conteúdo.");
      throw new RedeMuviXtreamError(code, res.status, message);
    }
    if (clientCache.size >= 128) clientCache.delete(clientCache.keys().next().value!);
    clientCache.set(path, { until: Date.now() + CLIENT_CACHE_TTL, value: body });
    return body;
  })().finally(() => {
    if (!signal) clientInFlight.delete(path);
  });

  if (!signal) clientInFlight.set(path, task);
  return task;
}

const SERVER_QUALITY_RANK: Record<string, number> = {
  mgeb: 100, // HLS 1080p (1920x800/1920x1080) with native HLS quality & audio tracks
  r2cdn: 90, // High-bitrate direct MP4 (Cloudflare R2, ~3.4 GB)
  astracdn: 85, // High-bitrate direct MP4 (~3.4 GB)
  nixplay: 80, // High-bitrate direct MP4 (R2, ~3.4 GB)
  dbonline: 75, // High-bitrate direct MP4 (~3.4 GB)
  seekee: 50, // HLS capped at 720p HD (with 540p/360p variants)
  newlive: 40, // Lower-bitrate MP4 (~1.9 GB)
};

function streamRank(stream: RedeMuviXtreamStream): number {
  const key = (stream.name || "").toLowerCase();
  if (key in SERVER_QUALITY_RANK) return SERVER_QUALITY_RANK[key];
  return stream.format === "hls" ? 60 : 30;
}

function rankStreams(streams: RedeMuviXtreamStream[], lang?: RedeMuviXtreamLang): RedeMuviXtreamStream[] {
  const matchesLang = (s: RedeMuviXtreamStream) => {
    if (!lang) return true;
    const l = (s.language || "").toLowerCase();
    return l.startsWith(lang) || Boolean(s.audioLangs?.some((a) => a.toLowerCase().startsWith(lang)));
  };
  const pool = streams.filter((s) => !s.isEmbed && s.url);
  const langPool = pool.filter(matchesLang);
  const primary = (langPool.length ? langPool : pool).slice().sort((a, b) => streamRank(b) - streamRank(a));
  const rest = pool.filter((s) => !primary.includes(s)).sort((a, b) => streamRank(b) - streamRank(a));
  const embeds = streams.filter((s) => s.isEmbed && s.url);
  const ranked = [...primary, ...rest, ...embeds];
  if (!ranked.length) {
    throw new RedeMuviXtreamError("no_stream", 404, "Nenhum link de reprodução disponível.");
  }
  return ranked;
}

function pickBestStream(streams: RedeMuviXtreamStream[], lang?: RedeMuviXtreamLang): RedeMuviXtreamStream {
  return rankStreams(streams, lang)[0];
}

export async function fetchRedeMuviXtreamMovie(
  tmdbId: number,
  lang?: RedeMuviXtreamLang,
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamApiResponse> {
  const query = new URLSearchParams();
  if (lang) query.set("lang", lang);
  addLookupParams(query, lookup);
  return fetchJson<RedeMuviXtreamApiResponse>(`/movie/${tmdbId}${query.size ? `?${query}` : ""}`, signal);
}

export async function resolveRedeMuviXtreamMovieCandidates(
  tmdbId: number,
  lang: RedeMuviXtreamLang = "pt",
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamStream[]> {
  const cachedAll = readCache<RedeMuviXtreamApiResponse>(`/movie/${tmdbId}`);
  if (cachedAll?.streams?.length) {
    return rankStreams(cachedAll.streams, lang);
  }
  const res = await fetchRedeMuviXtreamMovie(tmdbId, lang, signal, lookup);
  if (!res.streams.length) {
    const anyLang = await fetchRedeMuviXtreamMovie(tmdbId, undefined, signal, lookup);
    return rankStreams(anyLang.streams, lang);
  }
  return rankStreams(res.streams, lang);
}

export async function resolveRedeMuviXtreamMovie(
  tmdbId: number,
  lang: RedeMuviXtreamLang = "pt",
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamStream> {
  const ranked = await resolveRedeMuviXtreamMovieCandidates(tmdbId, lang, signal, lookup);
  return ranked[0];
}

export async function fetchRedeMuviXtreamTvMetadata(
  tmdbId: number,
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamApiResponse<RedeMuviXtreamMetadata>> {
  const query = new URLSearchParams();
  addLookupParams(query, lookup);
  return fetchJson<RedeMuviXtreamApiResponse<RedeMuviXtreamMetadata>>(
    `/tv/${tmdbId}${query.size ? `?${query}` : ""}`,
    signal
  );
}

export async function fetchRedeMuviXtreamEpisode(
  tmdbId: number,
  season: number,
  episode: number,
  lang?: RedeMuviXtreamLang,
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamApiResponse> {
  const query = new URLSearchParams();
  if (lang) query.set("lang", lang);
  addLookupParams(query, lookup);
  return fetchJson<RedeMuviXtreamApiResponse>(
    `/tv/${tmdbId}/s${season}/e${episode}${query.size ? `?${query}` : ""}`,
    signal
  );
}

export async function resolveRedeMuviXtreamEpisodeCandidates(
  tmdbId: number,
  season: number,
  episode: number,
  lang: RedeMuviXtreamLang = "pt",
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamStream[]> {
  const res = await fetchRedeMuviXtreamEpisode(tmdbId, season, episode, lang, signal, lookup);
  if (!res.streams.length) {
    const anyLang = await fetchRedeMuviXtreamEpisode(tmdbId, season, episode, undefined, signal, lookup);
    return rankStreams(anyLang.streams, lang);
  }
  return rankStreams(res.streams, lang);
}

export async function resolveRedeMuviXtreamEpisode(
  tmdbId: number,
  season: number,
  episode: number,
  lang: RedeMuviXtreamLang = "pt",
  signal?: AbortSignal,
  lookup?: RedeMuviXtreamLookup
): Promise<RedeMuviXtreamStream> {
  const ranked = await resolveRedeMuviXtreamEpisodeCandidates(tmdbId, season, episode, lang, signal, lookup);
  return ranked[0];
}

function addLookupParams(query: URLSearchParams, lookup?: RedeMuviXtreamLookup) {
  if (!lookup) return;
  query.set("title", lookup.title);
  if (lookup.originalTitle) query.set("original_title", lookup.originalTitle);
  if (lookup.year) query.set("year", lookup.year);
}

