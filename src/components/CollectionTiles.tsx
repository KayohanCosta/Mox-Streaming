import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { backdropUrl, tmdbSrcSet, type MediaItem } from "@/lib/tmdb";
import CatalogImage from "./CatalogImage";

const collections = [{ id: "movies", title: "Cinema" }, { id: "series", title: "Séries" }, { id: "anime", title: "Animes" }, { id: "doramas", title: "Doramas" }] as const;

function collectionArt(id: (typeof collections)[number]["id"], items: MediaItem[]) {
  const candidates = items.filter(item => item.backdrop_path);
  if (id === "series") return (candidates.find(item => item.genre_ids?.includes(18) && !item.genre_ids.includes(16)) || candidates.find(item => !item.genre_ids?.includes(16)) || candidates[0])?.backdrop_path;
  if (id === "anime") return (candidates.find(item => item.genre_ids?.includes(10759) && !item.genre_ids.includes(10762)) || candidates[0])?.backdrop_path;
  if (id === "doramas") return (candidates.find(item => item.original_language === "ko" && item.genre_ids?.includes(18)) || candidates.find(item => item.genre_ids?.includes(18)) || candidates[0])?.backdrop_path;
  return candidates[0]?.backdrop_path;
}

export default function CollectionTiles({ sources }: { sources: Record<(typeof collections)[number]["id"], MediaItem[]> }) {
  return <section className="collection-tiles" aria-label="Explore coleções">
    {collections.map(({ id, title }) => {
      const art = collectionArt(id, sources[id]);
      return <Link key={id} to={`/category/${id}`}>
        {art && <CatalogImage key={art} src={backdropUrl(art, "w780")} srcSet={tmdbSrcSet(backdropUrl(art, "w780"), [300,780])} sizes="(max-width: 700px) 45vw, 24vw" className="collection-art" width={780} height={439} alt="" onError={event => { event.currentTarget.style.visibility = "hidden"; }} />}
        <div className="collection-scrim" aria-hidden="true" />
        <h3>{title}</h3><span className="collection-arrow" aria-hidden="true"><ArrowUpRight size={20} /></span>
      </Link>;
    })}
  </section>;
}
