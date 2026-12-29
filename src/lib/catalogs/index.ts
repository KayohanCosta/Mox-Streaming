import { findMediaByImdb, type MediaItem } from '@/lib/tmdb';

export type CatalogMediaType = 'movie' | 'series';
export type CatalogScope = CatalogMediaType | 'all';
export type ImdbCatalogItem = { imdb_id: string; type: CatalogMediaType };
export const PLATFORM_CATALOGS = [
  { id: 'nfx', title: 'Em alta na Netflix' },
  { id: 'dnp', title: 'Em alta no Disney+' },
  { id: 'amp', title: 'Em alta no Prime Video' },
  { id: 'atp', title: 'Em alta no Apple TV+' },
  { id: 'hbm', title: 'Em alta na HBO Max' },
] as const;
const TOP_PLATFORMS = [...PLATFORM_CATALOGS,
  {id:'paramount',title:'Em alta no Paramount+'}, {id:'claro',title:'Em alta no Claro Video'}, {id:'globo',title:'Em alta no Globoplay'},
] as const;
export type PlatformId = typeof TOP_PLATFORMS[number]['id'];
export type PlatformCatalog = {id:PlatformId;title:string};
export interface CatalogAdapter {
  platforms?: readonly PlatformCatalog[];
  list(type: CatalogMediaType, platform: PlatformId): Promise<ImdbCatalogItem[]>;
}

export const CATALOG_TTL = 6 * 60 * 60 * 1000;
const IMDB_ID = /^tt\d{5,}$/;
const PREFIX = 'mox:platform-catalog:v1:';

type CacheEntry<T> = { expires: number; value: T };
function createCache<T>(name: string, limit: number) {
  const storageKey = `${PREFIX}${name}`;
  const entries = new Map<string, CacheEntry<T>>();
  const pending = new Map<string, Promise<T>>();
  let hydrated = false;
  function hydrate() {
    if (hydrated) return;
    hydrated = true;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]') as [string, CacheEntry<T>][];
      for (const [key, entry] of saved) if (entry.expires > Date.now()) entries.set(key, entry);
    } catch { /* Storage may be unavailable on TVs or private browsers. */ }
  }
  return async (key: string, load: () => Promise<T>): Promise<T> => {
    hydrate();
    const cached = entries.get(key);
    if (cached && cached.expires > Date.now()) return cached.value;
    const existing = pending.get(key);
    if (existing) return existing;
    const promise = load().then(value => {
      entries.delete(key);
      entries.set(key, { value, expires: Date.now() + CATALOG_TTL });
      for (const [id, entry] of entries) if (entry.expires <= Date.now()) entries.delete(id);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
      try { localStorage.setItem(storageKey, JSON.stringify(Array.from(entries))); } catch { /* memory fallback */ }
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}

const cachedList = createCache<ImdbCatalogItem[]>('lists', 30);
const cachedMedia = createCache<MediaItem | null>('tmdb', 350);

/** The manifest advertises no skip extra; the catalog returns its full ranked list. */
export function createStremioAdapter(baseUrl: string, timeoutMs = 5500, catalogId: (type:CatalogMediaType,platform:PlatformId)=>string = (_type,platform)=>platform): CatalogAdapter {
  const base = new URL(baseUrl.trim());
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) throw new Error('Invalid catalog URL');
  const root = base.href.replace(/\/+$/, '');
  return {
    list(type, platform) {
      const url = `${root}/catalog/${type}/${catalogId(type,platform)}.json`;
      return cachedList(url, async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetch(url, { signal: controller.signal, credentials: 'omit', mode: 'cors' });
          if (!response.ok) throw new Error('Catalog unavailable');
          const data = await response.json() as { metas?: unknown };
          if (!Array.isArray(data.metas)) throw new Error('Invalid catalog response');
          const ids = new Set<string>();
          for (const meta of data.metas) {
            if (!meta || typeof meta !== 'object' || (meta.type && meta.type !== type)) continue;
            const id = [meta.imdb_id, meta.id].find(value => typeof value === 'string' && IMDB_ID.test(value));
            if (id) ids.add(id);
          }
          return Array.from(ids, imdb_id => ({ imdb_id, type }));
        } finally { clearTimeout(timer); }
      });
    },
  };
}

const topSlugs:Record<PlatformId,string>={nfx:"netflix",dnp:"disney",amp:"amazon-prime",atp:"apple-tv",hbm:"hbo-max",paramount:"paramount-plus",claro:"claro-video",globo:"globoplay"};
export function createTopStreamingAdapter(manifestUrl:string): CatalogAdapter {
  const root=new URL(manifestUrl);if(root.protocol!=="https:"||root.hostname!=="top-streaming.stream"||root.username||root.password||!/^\/[a-f0-9-]{36}\/manifest\.json$/i.test(root.pathname))throw Error("Use o manifest personalizado do TOP Streaming");
  const adapter=createStremioAdapter(new URL(".",root).href,7500,(type,platform)=>topSlugs[platform]+"-"+(type==="movie"?"movies":"series")+"-brazil");
  return {...adapter,platforms:TOP_PLATFORMS};
}
export function configuredCatalogAdapter(): CatalogAdapter | null {
  const top=import.meta.env.VITE_TOP_STREAMING_MANIFEST_URL;
  if(top){try{return createTopStreamingAdapter(top);}catch{/* Existing TMDB shelves remain available. */}}
  const url = import.meta.env.VITE_STREMIO_CATALOG_BASE_URL;
  if (!url) return null;
  try { return createStremioAdapter(url); } catch { return null; }
}

/** Home alternates the rankings; category routes keep their own type only. */
export async function getPlatformList(adapter: CatalogAdapter, scope: CatalogScope, platform: PlatformId) {
  if (scope !== 'all') return adapter.list(scope, platform);
  const [movies, series] = await Promise.all([adapter.list('movie', platform), adapter.list('series', platform)]);
  const result: ImdbCatalogItem[] = [];
  for (let i = 0; i < Math.max(movies.length, series.length); i++) {
    if (movies[i]) result.push(movies[i]);
    if (series[i]) result.push(series[i]);
  }
  return result;
}

export function resolveCatalogItem(item: ImdbCatalogItem) {
  return cachedMedia(`${item.type}:${item.imdb_id}`, () => findMediaByImdb(item.imdb_id, item.type === 'movie' ? 'movie' : 'tv'));
}
