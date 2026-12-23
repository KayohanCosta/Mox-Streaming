import { useState, useEffect, useMemo } from "react";
import { fetchTrending, fetchTop10Brasil, fetchNowPlayingBrazil, fetchCategory, CATEGORIES, type MediaItem } from "@/lib/tmdb";

import { selectHomeHighlights } from '@/lib/home-highlights';

export function useHomeCatalog() {
  const [trending, setTrending] = useState<MediaItem[]>([]);
  const [nowPlaying, setNowPlaying] = useState<MediaItem[]>([]);
  const [top10, setTop10] = useState<MediaItem[]>([]);
  const [movies, setMovies] = useState<MediaItem[]>([]);
  const [series, setSeries] = useState<MediaItem[]>([]);
  const [anime, setAnime] = useState<MediaItem[]>([]);
  const [doramas, setDoramas] = useState<MediaItem[]>([]);
  const [novelas, setNovelas] = useState<MediaItem[]>([]);
  const [pending,setPending]=useState<Record<string,boolean>>({trending:true,nowPlaying:true,top10:true,movies:true,series:true,anime:true,doramas:true,novelas:true});
  const [failed,setFailed]=useState<string[]>([]);
  const [attempt,setAttempt]=useState(0);
  // Reuse already fetched titles and their real genre metadata; hide sparse rows.
  const genrePool = [...movies.map(item => ({ ...item, media_type: "movie" })), ...series.map(item => ({ ...item, media_type: "tv" }))];
  const genreRows = [
    { title: "Ação e aventura", ids: [28, 12, 10759] },
    { title: "Comédia", ids: [35] },
    { title: "Drama", ids: [18] },
  ].map(genre => ({ title: genre.title, items: genrePool.filter(item => item.poster_path && item.genre_ids?.some(id => genre.ids.includes(id))) }));

  useEffect(() => {
    let active=true;setFailed([]);setPending({trending:true,nowPlaying:true,top10:true,movies:true,series:true,anime:true,doramas:true,novelas:true});
    const run=<T,>(key:string,promise:Promise<T>,apply:(data:T)=>void)=>{void promise.then(data=>{if(active)apply(data);}).catch(()=>{if(active)setFailed(old=>[...old,key]);}).finally(()=>{if(active)setPending(old=>({...old,[key]:false}));});};
    run('trending',fetchTrending(),setTrending);run('top10',fetchTop10Brasil(20),setTop10);
    run('nowPlaying',fetchNowPlayingBrazil(),setNowPlaying);
    run('movies',fetchCategory(CATEGORIES.movies),data=>setMovies(data.results));
    run('series',fetchCategory(CATEGORIES.series),data=>setSeries(data.results));
    run('anime',fetchCategory(CATEGORIES.anime),data=>setAnime(data.results));
    run('doramas',fetchCategory(CATEGORIES.doramas),data=>setDoramas(data.results));
    run('novelas',fetchCategory(CATEGORIES.novelas),data=>setNovelas(data.results));
    return()=>{active=false;};
  }, [attempt]);

  const highlights = useMemo(() => selectHomeHighlights(nowPlaying, trending), [nowPlaying, trending]);
  return { highlights,nowPlaying,trending,top10,movies,series,anime,doramas,novelas,pending,failed,genreRows,retry:()=>setAttempt(n=>n+1) };
}
