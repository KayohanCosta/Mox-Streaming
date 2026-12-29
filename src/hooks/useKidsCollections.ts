import { useEffect, useState } from "react";
import { categoryShelfSource, fetchCatalogSource } from "@/lib/catalog-browser";
import { isKidsProfile } from "@/lib/profiles";

export type KidsCollections = { anime: boolean; doramas: boolean };
const MIN_TITLES = 6;
let cache: Promise<KidsCollections> | null = null;

/** Animes e doramas só aparecem no perfil Kids quando existem títulos infantis suficientes. */
export function loadKidsCollections() {
  cache ??= Promise.all((["anime", "doramas"] as const).map(collection =>
    fetchCatalogSource(categoryShelfSource("tv", "popular", "", collection)).then(data => data.results.length >= MIN_TITLES).catch(() => false)
  )).then(([anime, doramas]) => ({ anime, doramas }));
  return cache;
}
export function useKidsCollections(): KidsCollections {
  const [state, setState] = useState<KidsCollections>({ anime: false, doramas: false });
  useEffect(() => {
    if (!isKidsProfile()) return;
    let active = true;
    void loadKidsCollections().then(value => { if (active) setState(value); });
    return () => { active = false; };
  }, []);
  return state;
}
