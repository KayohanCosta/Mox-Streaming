import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import ContentRow from './ContentRow';
import useNearViewport from '@/hooks/useNearViewport';
import { CATALOG_TTL, PLATFORM_CATALOGS, configuredCatalogAdapter, getPlatformList, resolveCatalogItem, type CatalogAdapter, type CatalogScope, type ImdbCatalogItem, type PlatformId } from '@/lib/catalogs';
import type { MediaItem } from '@/lib/tmdb';
import { claimHomeTitles } from '@/lib/home-catalog-order';

type Snapshot = { ids: ImdbCatalogItem[]; cursor: number; items: MediaItem[]; expires: number };
const visited = new Map<string, Snapshot>();
function resume(key: string) {
  const entry = visited.get(key);
  return entry && entry.expires > Date.now() ? entry : null;
}

function PlatformRow({ adapter, scope, platform, title, uniqueItems, onResolved }: { adapter: CatalogAdapter; scope: CatalogScope; platform: PlatformId; title: string; uniqueItems?: MediaItem[]; onResolved?: (platform: PlatformId, items: MediaItem[]) => void }) {
  const key = `${scope}:${platform}`;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => resume(key));
  const current = useRef(snapshot);
  const [hidden, setHidden] = useState(false);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const extraBatch = useRef(false);
  const mounted = useRef(false);
  const placeholder = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(placeholder, (!snapshot || Boolean(uniqueItems && !uniqueItems.length)) && !hidden, 150);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const loadMore = useCallback(async () => {
    if (busy.current || hidden) return;
    const previous = current.current;
    if (previous && previous.cursor >= previous.ids.length) return;
    busy.current = true;
    setLoading(true);
    try {
      const ids = previous?.ids ?? await getPlatformList(adapter, scope, platform);
      const width = placeholder.current?.clientWidth || window.innerWidth;
      const cardWidth = measure.current?.getBoundingClientRect().width || 200;
      // One viewport plus the next partly visible card. Never resolve the full feed.
      const batchSize = Math.max(2, Math.min(10, Math.ceil(Math.max(0, width - 40) / (cardWidth + 14)) + 1));
      let cursor = previous?.cursor ?? 0;
      const items = [...(previous?.items ?? [])];
      const target = items.length + batchSize;
      // Fill gaps from IDs not found in TMDB, with bounded look-ahead.
      let budget = batchSize * 2;
      while (cursor < ids.length && items.length < target && budget > 0) {
        const count = Math.min(4, target - items.length, budget, ids.length - cursor);
        const batch = ids.slice(cursor, cursor + count);
        cursor += batch.length;
        budget -= batch.length;
        const resolved = await Promise.all(batch.map(item => resolveCatalogItem(item).catch(() => null)));
        for (const item of resolved) if (item && !items.some(other => other.id === item.id && other.media_type === item.media_type)) items.push(item);
        if (!mounted.current) return;
      }
      if (!mounted.current) return;
      if (!items.length) { setHidden(true); return; }
      const next = { ids, cursor, items, expires: previous?.expires ?? Date.now() + CATALOG_TTL };
      current.current = next;
      visited.set(key, next);
      setSnapshot(next);
    } catch {
      if (mounted.current && !previous?.items.length) setHidden(true);
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [adapter, scope, platform, key, hidden]);

  useEffect(() => { if (near && !current.current && !hidden) void loadMore(); }, [near, hidden, loadMore]);
  useEffect(() => { if (snapshot) onResolved?.(platform, snapshot.items); }, [snapshot, platform, onResolved]);
  const rowItems = uniqueItems ?? snapshot?.items ?? [];
  // When the first viewport is all duplicates, look ahead once, not through the whole catalog.
  useEffect(() => {
    if (near && snapshot && uniqueItems && !rowItems.length && !loading && !extraBatch.current && snapshot.cursor < snapshot.ids.length) {
      extraBatch.current = true; void loadMore();
    }
  }, [near, snapshot, uniqueItems, rowItems.length, loading, loadMore]);
  if (hidden) return null;
  return <div ref={placeholder} className={snapshot ? 'platform-catalog-row' : 'platform-catalog-row is-pending'}>
    <span aria-hidden="true" className="platform-card-measure" ref={measure} />
    {snapshot && <ContentRow title={title} items={rowItems} mediaType={scope === 'movie' ? 'filme' : 'platform'} showSeasons={scope === 'series'} onRequestMore={snapshot.cursor < snapshot.ids.length && !loading ? loadMore : undefined} loadingMore={loading} />}
  </div>;
}

/** Optional shelves live alongside the existing TMDB catalog and never replace it. */
export default function PlatformCatalogRows({ scope, excludeKeys, afterRows }: { scope: CatalogScope; excludeKeys?: ReadonlySet<string>; afterRows?: (seen: ReadonlySet<string>) => ReactNode }) {
  const [adapter] = useState(configuredCatalogAdapter);
  const platforms=adapter?.platforms || PLATFORM_CATALOGS;
  const [resolved, setResolved] = useState<Partial<Record<PlatformId, MediaItem[]>>>(() => Object.fromEntries(
    platforms.map(platform => [platform.id, resume(`${scope}:${platform.id}`)?.items ?? []])
  ));
  const report = useCallback((platform: PlatformId, items: MediaItem[]) => {
    setResolved(old => old[platform] === items ? old : { ...old, [platform]: items });
  }, []);
  const seen = new Set(excludeKeys);
  const selected = platforms.map(platform => adapter && excludeKeys ? claimHomeTitles(resolved[platform.id] ?? [], seen) : undefined);
  return <>{adapter && platforms.map((platform,index) => <PlatformRow key={`${scope}:${platform.id}`} adapter={adapter} scope={scope} platform={platform.id} title={platform.title} uniqueItems={selected[index]} onResolved={excludeKeys ? report : undefined} />)}{afterRows?.(seen)}</>;
}
