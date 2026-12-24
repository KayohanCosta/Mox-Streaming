import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import HeroBanner from "@/components/HeroBanner";
import ContentRow from "@/components/ContentRow";
import SiteFooter from "@/components/SiteFooter";
import CatalogNotice from "@/components/CatalogNotice";
import { fetchCategory, KIDS_ROWS, type MediaItem } from "@/lib/tmdb";

type Row = { title: string; items: MediaItem[]; type: "movie" | "tv" };

/** Início do perfil Kids: só animação/família com classificação livre ou 10 anos (certificação BR). */
export default function KidsHome() {
  const [rows, setRows] = useState<Row[]>([]);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setPending(true); setFailed(false);
    Promise.allSettled(KIDS_ROWS.map(row => fetchCategory(row.path))).then(results => {
      if (!active) return;
      const seen = new Set<number>();
      const next: Row[] = [];
      results.forEach((result, index) => {
        if (result.status !== "fulfilled") return;
        const type = KIDS_ROWS[index].path.startsWith("discover/tv") ? "tv" : "movie";
        const items = result.value.results
          .filter(item => item.poster_path && !seen.has(item.id))
          .slice(0, 14)
          .map(item => { seen.add(item.id); return { ...item, media_type: type }; });
        if (items.length >= 4) next.push({ title: KIDS_ROWS[index].title, items, type });
      });
      setRows(next); setFailed(results.some(r => r.status === "rejected")); setPending(false);
    });
    return () => { active = false; };
  }, [attempt]);
  const highlights = rows.flatMap(row => row.items).filter(item => item.backdrop_path).slice(0, 5);
  return (
    <div className="premium-home kids-home min-h-screen bg-background">
      <Navbar />
      <div className="home-top-space" aria-hidden="true" />
      <HeroBanner items={highlights} isLoading={pending && !highlights.length} />
      <main className="home-catalog">
        {failed && <CatalogNotice className="home-notice" onRetry={() => setAttempt(n => n + 1)}>Algumas coleções não carregaram. Você pode continuar explorando as demais.</CatalogNotice>}
        {rows.map(row => <ContentRow key={row.title} title={row.title} items={row.items} mediaType={row.type === "tv" ? "serie" : "filme"} />)}
      </main>
      <SiteFooter />
    </div>
  );
}
