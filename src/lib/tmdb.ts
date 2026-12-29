import { recentCinemaRelease } from "./watch-providers";
import { isKidsProfile } from "./profiles";
// A chave v3 do TMDB é enviada pelo navegador, portanto é pública por natureza.
const TMDB_API_KEY = import.meta.env.VITE_TMDB_API_KEY || "5768cb6af3cda69c23d9b4075c0aac34";
const BASE_URL = "https://api.themoviedb.org/3/";
const IMG_BASE = "https://image.tmdb.org/t/p/";

export { TMDB_API_KEY, BASE_URL, IMG_BASE };

export interface MediaItem {
  id: number;
  original_language?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  vote_count?: number;
  release_date?: string;
  first_air_date?: string;
  media_type?: string;
  genre_ids?: number[];
  popularity: number;
  number_of_seasons?: number;
}

export interface MediaDetails extends MediaItem {
  production_countries?: { iso_3166_1: string; name: string }[];
  origin_country?: string[];
  production_companies?: { id: number; name: string }[];
  created_by?: { id: number; name: string }[];
  networks?: { id: number; name: string }[];
  status?: string;
  imdb_id?: string;
  external_ids?: { imdb_id?: string; tvdb_id?: number };
  genres: { id: number; name: string }[];
  runtime?: number;
  episode_run_time?: number[];
  number_of_seasons?: number;
  credits: {
    cast: CastMember[];
    crew: { job: string; name: string; profile_path: string | null }[];
  };
  "watch/providers"?: {
    results?: {
      BR?: {
        link?: string;
        flatrate?: Provider[];
        free?: Provider[];
        ads?: Provider[];
        rent?: Provider[];
        buy?: Provider[];
      };
    };
  };
  seasons?: Season[];
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string;
}

export interface Season {
  id: number;
  season_number: number;
  name: string;
  episode_count: number;
  poster_path: string | null;
  air_date?: string;
}

export interface Episode {
  id: number;
  runtime?: number;
  episode_number: number;
  name: string;
  overview: string;
  still_path: string | null;
  air_date?: string;
  vote_average: number;
}

export function getTitle(item: MediaItem): string {
  return item.title?.trim() || item.name?.trim() || item.original_title?.trim() || item.original_name?.trim() || "Sem título";
}

export function getYear(item: MediaItem): string {
  return (item.release_date || item.first_air_date || "").split("-")[0];
}

export function getRating(item: MediaItem): number {
  return Math.round(item.vote_average * 10);
}

export function posterUrl(path: string | null, size = "w500"): string {
  if (!path) return "/placeholder.svg";
  return `${IMG_BASE}${size}${path}`;
}

export function backdropUrl(path: string | null, size = "original"): string {
  if (!path) return "/placeholder.svg";
  return `${IMG_BASE}${size}${path}`;
}

/** Use only TMDB's supported discrete variants; preserve external/local URLs. */
export function tmdbSrcSet(url: string, widths: readonly number[]): string | undefined {
  const match = /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|w\d+)(\/[^?#]+)$/.exec(url);
  if (!match) return undefined;
  return widths.map(width => `${IMG_BASE}w${width}${match[1]} ${width}w`).join(", ");
}

const metadataCache=new Map<string,{expires:number;promise:Promise<unknown>}>();
async function tmdbFetch<T>(endpoint: string, language: "pt-BR" | "pt-PT" | "en-US" = "pt-BR"): Promise<T> {
  const cacheKey=language === "pt-BR" ? endpoint : `${language}:${endpoint}`;
  const cached=metadataCache.get(cacheKey);
  if(cached&&cached.expires>Date.now())return cached.promise as Promise<T>;
  const controller=new AbortController();const deadline=setTimeout(()=>controller.abort(),15_000);
  const sep=endpoint.includes("?")?"&":"?";
  const promise=fetch(`${BASE_URL}${endpoint}${sep}api_key=${TMDB_API_KEY}&language=${language}`,{signal:controller.signal}).then(res=>{if(!res.ok)throw new Error(`TMDB error: ${res.status}`);return res.json() as Promise<T>;}).finally(()=>clearTimeout(deadline));
  const entry={expires:Date.now()+300_000,promise};
  if(metadataCache.size>=128)metadataCache.delete(metadataCache.keys().next().value!);
  metadataCache.set(cacheKey,entry);
  void promise.catch(()=>{if(metadataCache.get(cacheKey)===entry)metadataCache.delete(cacheKey);});
  return promise;
}

interface TitleLogo {
  file_path: string;
  iso_639_1: string | null;
  vote_average: number;
}

async function fetchTitleArtwork(item: MediaItem) {
  const type = item.media_type === "movie" || item.release_date ? "movie" : "tv";
  const languages = [...new Set(["pt", "en", item.original_language, "null"].filter(Boolean))];
  const { logos = [], backdrops = [] } = await tmdbFetch<{ logos?: TitleLogo[]; backdrops?: {file_path: string; iso_639_1: string | null; vote_average: number}[] }>(
    `${type}/${item.id}/images?include_image_language=${languages.join(",")}`
  );
  for (const language of languages) {
    const best = logos
      .filter(logo => logo.file_path && (logo.iso_639_1 ?? "null") === language)
      .sort((a, b) => b.vote_average - a.vote_average)[0];
    if (best) {
      const size = best.file_path.endsWith(".svg") ? "original" : "w300";
      return { logo: `${IMG_BASE}${size}${best.file_path}`, backdrops };
    }
  }
  return { logo: null, backdrops };
}

export async function fetchTitleLogo(item: MediaItem): Promise<string | null> {
  return (await fetchTitleArtwork(item)).logo;
}

/** Localized backdrop tags are TMDB’s indication of artwork that may include title text. */
export async function fetchEditorialArtwork(item: MediaItem) {
  const {logo, backdrops} = await fetchTitleArtwork(item);
  const original = backdrops.find(image => image.file_path === item.backdrop_path);
  return {logo, embeddedTitle: Boolean(original?.iso_639_1)};
}

export async function fetchTrending(): Promise<MediaItem[]> {
  const [movies, tv] = await Promise.all([
    tmdbFetch<{ results: MediaItem[] }>("trending/movie/day"),
    tmdbFetch<{ results: MediaItem[] }>("trending/tv/day"),
  ]);
  return [...movies.results, ...tv.results]
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 20)
    .map((item) => ({
      ...item,
      media_type: item.first_air_date ? "tv" : "movie",
    }));
}

/** TMDB's regional theatrical list, not trending or streaming availability. */
type CinemaPage = { results: MediaItem[]; total_pages?: number };
function nowPlayingPage(page = 1) {
  return tmdbFetch<CinemaPage>(`movie/now_playing?region=BR&page=${page}`);
}
function releasedForCinema(item: MediaItem) {
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return Boolean(item.release_date && item.release_date <= today);
}
export async function fetchNowPlayingBrazil(): Promise<MediaItem[]> {
  const data = await nowPlayingPage();
  return data.results.filter(item => item.poster_path && releasedForCinema(item) && recentCinemaRelease(item.release_date, false))
    .map(item => ({ ...item, media_type: "movie" }));
}

// Reuse the Home page's first request. Only scan further pages for titles
// absent from it, and share the bounded regional index across detail visits.
let cinemaIndex: { expires: number; promise: Promise<Set<number>> } | undefined;
export async function fetchCinemaAvailability(id: number): Promise<boolean> {
  if (cinemaIndex && cinemaIndex.expires > Date.now()) return (await cinemaIndex.promise).has(id);
  const first = await nowPlayingPage();
  if (first.results.some(item => item.id === id && releasedForCinema(item))) return true;
  if (cinemaIndex && cinemaIndex.expires > Date.now()) return (await cinemaIndex.promise).has(id);
  const load = async () => {
    const ids = new Set(first.results.filter(releasedForCinema).map(item => item.id));
    const last = Math.min(25, first.total_pages || 1);
    for (let page = 2; page <= last; page += 3) {
      const pages = await Promise.all(Array.from({ length: Math.min(3, last - page + 1) }, (_, i) => nowPlayingPage(page + i)));
      for (const data of pages) for (const item of data.results) if (releasedForCinema(item)) ids.add(item.id);
    }
    return ids;
  };
  const entry = { expires: Date.now() + 30 * 60 * 1000, promise: load() };
  cinemaIndex = entry;
  void entry.promise.catch(() => { if (cinemaIndex === entry) cinemaIndex = undefined; });
  return (await entry.promise).has(id);
}

export async function fetchTop10Brasil(limit = 10): Promise<MediaItem[]> {
  const data = await tmdbFetch<{ results: MediaItem[] }>("trending/all/week?region=BR");
  return data.results
    .filter(item => item.media_type === "movie" || item.media_type === "tv" || (!item.media_type && Boolean(item.title || item.first_air_date)))
    .slice(0, limit)
    .map((item) => ({
      ...item,
      media_type: item.media_type || (item.first_air_date ? "tv" : "movie"),
    }));
}

export async function fetchWatchProviders(type: "movie" | "tv"): Promise<Provider[]> {
  const data = await tmdbFetch<{ results: Provider[] }>(`watch/providers/${type}?watch_region=BR`);
  return data.results;
}

export async function fetchCategory(
  endpoint: string,
  page = 1
): Promise<{ results: MediaItem[]; total_pages: number; total_results?: number }> {
  return tmdbFetch(`${endpoint}&page=${page}`);
}

/** Small metadata request for the count on visible series cards, not credits or playback. */
export async function fetchSeasonCount(id: number): Promise<number | undefined> {
  const data = await tmdbFetch<{number_of_seasons?:number}>(`tv/${id}`);
  return typeof data.number_of_seasons === 'number' ? data.number_of_seasons : undefined;
}

export async function fetchDetails(id: number, type: "movie" | "tv"): Promise<MediaDetails> {
  return tmdbFetch(`${type}/${id}?append_to_response=credits,watch/providers,external_ids`);
}

export type TitleSynopsis = { text: string; language: string };
type OverviewTranslation = { iso_639_1?: string; iso_3166_1?: string; data?: { overview?: string } };

/** Resolve only missing metadata; use real TMDB translations, never generated plot text. */
export async function fetchTitleSynopsis(item: MediaItem, type: 'movie' | 'tv'): Promise<TitleSynopsis | null> {
  const text = item.overview?.trim();
  if (text) return {text, language: 'pt-BR'};
  const endpoint = type + '/' + item.id;
  const translations = await tmdbFetch<{ translations?: OverviewTranslation[] }>(endpoint + '/translations').catch(() => null);
  const candidates = (translations?.translations ?? []).filter(entry => entry.data?.overview?.trim());
  const choose = (language: string, region?: string) => candidates.find(entry => entry.iso_639_1 === language && (!region || entry.iso_3166_1 === region));
  const best = choose('pt', 'BR') ?? choose('pt', 'PT') ?? choose('pt') ?? choose('en', 'US') ?? choose('en') ?? choose(item.original_language || '') ?? candidates[0];
  if (best?.data?.overview) {
    const language = [best.iso_639_1, best.iso_3166_1].filter(Boolean).join('-') || 'und';
    return {text: best.data.overview.trim(), language};
  }
  // Regional detail responses can have descriptions missing from the translations feed.
  const alternates = await Promise.all((['pt-PT', 'en-US'] as const).map(async language => {
    const data = await tmdbFetch<{overview?: string}>(endpoint, language).catch(() => null);
    return data?.overview?.trim() ? {text: data.overview.trim(), language} : null;
  }));
  return alternates.find(Boolean) ?? null;
}

export async function fetchSeasonEpisodes(tvId: number, seasonNumber: number): Promise<Episode[]> {
  const data = await tmdbFetch<{ episodes: Episode[] }>(`tv/${tvId}/season/${seasonNumber}`);
  return data.episodes;
}

export interface VideoResult {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  iso_639_1?: string;
  iso_3166_1?: string;
  official?: boolean;
}

const dubbedTrailer = /\b(dublad[oa]s?|dublagem|dobrad[oa]s?|dobragem)\b/i;
const subtitledTrailer = /\b(legendad[oa]s?|legendas?|subtitled|subtitles?)\b/i;
// Chamadas de programação de TV (ex.: "Feriadão SBT") não são trailers do título.
const televisionPromo = /\b(sbt|feriad[aã]o|sess[aã]o da tarde|tela quente|coruj[aã]o|supercine|temperatura m[aá]xima|cine\s?maior)\b/i;
const portugueseLabel = /portugu[eê]s|portuguese|\bpt[-_ ]?(?:br|pt)\b/i;
const foreignLanguageLabel = /(?:legendad[oa]s?|legendas?|subtitles?|dublad[oa]s?|dobrad[oa]s?)\s+(?:em |in )?(?:ingl[eê]s|espanhol|franc[eê]s|english|spanish|french)\b/i;

/** Explicit Portuguese dubbing first, then Portuguese subtitles, then unlabelled Portuguese metadata. */
function trailerLanguageRank(video: VideoResult): number {
  if (video.site !== "YouTube" || !video.key || !["Trailer", "Teaser"].includes(video.type)) return 0;
  const name = video.name || "";
  if (televisionPromo.test(name)) return 0;
  const portuguese = video.iso_639_1?.toLowerCase() === "pt";
  if (foreignLanguageLabel.test(name) && !portugueseLabel.test(name)) return 0;
  if (dubbedTrailer.test(name)) return 3;
  if (subtitledTrailer.test(name)) {
    // TMDB sometimes identifies original audio as the video's language even
    // when the title explicitly identifies Portuguese subtitles.
    return portuguese || portugueseLabel.test(name) || /\b(legendad[oa]s?|legendas?)\b/i.test(name) ? 2 : 0;
  }
  return portuguese ? 1 : 0;
}

function portugueseTrailers(results: VideoResult[]) {
  return results.filter(video => trailerLanguageRank(video) > 0);
}

export async function fetchVideos(id: number, type: "movie" | "tv"): Promise<VideoResult[]> {
  const endpoint = `${type}/${id}/videos`;
  const data = await tmdbFetch<{ results: VideoResult[] }>(endpoint);
  const brazilian = portugueseTrailers(data.results || []);
  if (brazilian.some(video => trailerLanguageRank(video) === 3 && video.type === "Trailer")) return brazilian;

  // Look for a confirmed dubbed trailer before falling back to subtitles.
  try {
    const fallback = await tmdbFetch<{ results: VideoResult[] }>(endpoint, "pt-PT");
    return [...brazilian, ...portugueseTrailers(fallback.results || [])];
  } catch (error) {
    if (brazilian.length) return brazilian;
    throw error;
  }
}

export function selectTrailerKey(results: VideoResult[]) {
  const priority = (video: VideoResult) =>
    trailerLanguageRank(video) * 100 +
    (video.type === "Trailer" ? 8 : 0) +
    (video.iso_3166_1 === "BR" ? 2 : 0) +
    (video.official ? 1 : 0);
  return portugueseTrailers(results).sort((a, b) => priority(b) - priority(a))[0]?.key ?? null;
}

/** Optional international trailer, explicitly labelled when Portuguese is not available. */
export async function fetchOriginalTrailer(id: number, type: "movie" | "tv"): Promise<{ key: string; version: 'portuguese' | 'original' } | null> {
  const data = await tmdbFetch<{ results: VideoResult[] }>(`${type}/${id}/videos`, 'en-US');
  const results = data.results || [];
  const localized = selectTrailerKey(results);
  if (localized) return { key: localized, version: 'portuguese' };
  const official = results.filter(video => video.site === 'YouTube' && video.official && video.key && video.type === 'Trailer');
  return official[0] ? { key: official[0].key, version: 'original' } : null;
}

export async function fetchSimilar(id: number, type: "movie" | "tv"): Promise<MediaItem[]> {
  const data = await tmdbFetch<{ results: MediaItem[] }>(`${type}/${id}/recommendations`);
  return data.results.map((item) => ({ ...item, media_type: type }));
}

export async function fetchCertification(id: number, type: "movie" | "tv"): Promise<string | null> {
  if (type === "movie") {
    const data = await tmdbFetch<{ results: { iso_3166_1: string; release_dates: { certification: string }[] }[] }>(
      `movie/${id}/release_dates`
    );
    const br = data.results.find((r) => r.iso_3166_1 === "BR");
    const cert = br?.release_dates?.find((r) => r.certification)?.certification;
    return cert || null;
  }
  const data = await tmdbFetch<{ results: { iso_3166_1: string; rating: string }[] }>(
    `tv/${id}/content_ratings`
  );
  const br = data.results.find((r) => r.iso_3166_1 === "BR");
  return br?.rating || null;
}

export async function searchMulti(
  query: string,
  page = 1
): Promise<{ results: MediaItem[]; total_pages: number }> {
  const data = await tmdbFetch<{ results: MediaItem[]; total_pages: number }>(`search/multi?query=${encodeURIComponent(query)}&page=${page}&include_adult=false`);
  // Perfil Kids: só aparecem títulos de animação/família; a classificação é conferida de novo na página do título.
  return isKidsProfile() ? { ...data, results: data.results.filter(item => isKidsTitle(item as MediaItem & { adult?: boolean })) } : data;
}

// Category endpoints
export const CATEGORIES = {
  movies: "movie/popular?sort_by=popularity.desc&vote_count.gte=1000",
  series: "tv/top_rated?sort_by=popularity.desc&vote_count.gte=1000",
  anime: "discover/tv?sort_by=popularity.desc&with_genres=16&with_keywords=210024|222243&vote_count.gte=100",
  doramas: "discover/tv?sort_by=popularity.desc&with_original_language=ko|ja|zh&with_genres=18&without_genres=16&vote_count.gte=50",
  novelas: "discover/tv?sort_by=popularity.desc&with_origin_country=BR&with_genres=10766&without_keywords=210024|222243&vote_count.gte=20",
} as const;

/** Resolve external catalog IDs through the same localized TMDB client as the app. */
export async function findMediaByImdb(imdbId: string, type: 'movie' | 'tv'): Promise<MediaItem | null> {
  if (!/^tt\d{5,}$/.test(imdbId)) return null;
  const data = await tmdbFetch<{ movie_results?: MediaItem[]; tv_results?: MediaItem[] }>(`find/${imdbId}?external_source=imdb_id`);
  const item = (type === 'movie' ? data.movie_results : data.tv_results)?.[0];
  return item && item.id && item.poster_path ? { ...item, media_type: type } : null;
}

/** Gêneros infantis/família da TMDB: Animação 16, Família 10751, Kids (TV) 10762. */
export const KIDS_GENRES = [16, 10751, 10762];
const KIDS_BASE = 'sort_by=popularity.desc&include_adult=false&vote_count.gte=80';
const KIDS_MOVIE = `discover/movie?${KIDS_BASE}&certification_country=BR&certification.lte=10`;
export const KIDS_ROWS = [
  { title: 'Animações para toda a família', path: `${KIDS_MOVIE}&with_genres=16` },
  { title: 'Aventuras em família', path: `${KIDS_MOVIE}&with_genres=10751,12` },
  { title: 'Filmes para rir juntos', path: `${KIDS_MOVIE}&with_genres=35,10751` },
  { title: 'Séries infantis', path: `discover/tv?${KIDS_BASE}&with_genres=10762` },
  { title: 'Desenhos animados', path: `discover/tv?${KIDS_BASE}&with_genres=16,10751` },
] as const;
export const isKidsTitle = (item: Pick<MediaItem, 'genre_ids' | 'media_type'> & { adult?: boolean }) =>
  !item.adult && (item.media_type === 'movie' || item.media_type === 'tv') && !!item.genre_ids?.some(id => KIDS_GENRES.includes(id));
