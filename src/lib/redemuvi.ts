import type { MediaItem } from "./tmdb";

// In the local app, a missing RedeMuvi login must never switch a movie to a different provider.
export const redeMuviMovieAPI = import.meta.env.DEV ? "/api/redemuvi-catalog" : "";

export const redeMuviAPI = import.meta.env.DEV && import.meta.env.VITE_REDEMUVI_ACTIVE &&
  import.meta.env.VITE_ADDON_LOCAL_TEST !== "1" ? "/api/redemuvi-catalog" : "";

export async function resolveRedeMuviMovie(id: number, language: "pt" | "en", signal?: AbortSignal) {
  const path = `${redeMuviMovieAPI}/v1/tmdb/movie/${id}/stream?language=${language}`;
  // Resolve on play only. The server caches the signed redirect for the video element.
  const response = await fetch(path, { redirect: "manual", cache: "no-store", signal });
  if (response.type === "opaqueredirect" || response.status === 302) return path;
  const data = await response.json().catch(() => null);
  switch (data?.error?.code) {
    case "redemuvi_not_configured":
      throw new Error("Falta configurar o usuário e a senha da API da RedeMuvi neste servidor local.");
    case "access_denied":
      throw new Error("A RedeMuvi recusou o acesso. Confira a conta e o domínio autorizado.");
    case "tmdb_not_mapped":
      throw new Error("Este filme ainda não está disponível na RedeMuvi.");
    case "language_unavailable":
      throw new Error("Esta versão do filme não está disponível na RedeMuvi.");
    default:
      throw new Error(response.status === 429 ? "Limite da RedeMuvi atingido. Tente novamente em um minuto."
        : "Não foi possível carregar o filme pela RedeMuvi. Tente novamente.");
  }
}

export function isLocalOrigin(host: string) {
  return !host.includes(".") || host === "localhost" || host.endsWith(".localhost") ||
    host.endsWith(".local") || host.startsWith("[") || /^\d+(?:\.\d+){3}$/.test(host);
}

// The two IDs are the movie and series examples published in the official embed docs.
export function isRedeMuviDetailPreview(type: string | undefined, id: number) {
  if (import.meta.env.VITE_DIRETOFLIX_MANIFEST_URL) return false;
  // Temporary opt-in: the external player replaces MOX playback without removing it.
  if (import.meta.env.VITE_REDEMUVI_EMBED_MODE === "true") {
    return (type === "movie" || type === "tv") && Number.isSafeInteger(id) && id > 0;
  }
  const enabled = import.meta.env.DEV || import.meta.env.VITE_REDEMUVI_DETAIL_PREVIEW === "true";
  return enabled && !redeMuviAPI && import.meta.env.VITE_ADDON_LOCAL_TEST !== "1" &&
    ((type === "movie" && id === 19995) || (type === "tv" && id === 25));
}

// https://ww1.redemuvi.com/docs/embed — series accepts an optional season and episode.
export function redeMuviUrl(item: Pick<MediaItem, "id" | "media_type" | "release_date">, backup = false, selection?: { season: number; episode: number }) {
  if (!Number.isSafeInteger(item.id) || item.id <= 0) return null;
  const type = item.media_type || (item.release_date ? "movie" : "tv");
  if (type !== "movie" && type !== "tv") return null;
  const host = backup ? "embed.redemuviapi.lat" : "embed.redemuvi.lat";
  const route = type === "movie" ? "movie" : "series";
  if (selection && (type !== "tv" || ![selection.season, selection.episode].every(n=>Number.isSafeInteger(n)&&n>0))) return null;
  const path = selection ? `/${selection.season}/${selection.episode}` : "";
  return `https://${host}/${route}/${item.id}${path}?color=B784FA`;
}
