import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, ArrowRight, Loader2, X } from "lucide-react";
import { searchMulti, type MediaItem } from "@/lib/tmdb";
import { catalogSources, catalogKey, fetchCatalogSource, genresFor, type CatalogType } from "@/lib/catalog-browser";
import Navbar from "@/components/Navbar";
import TvTextInput from "@/components/TvTextInput";
import SiteFooter from "@/components/SiteFooter";
import MediaCard from "@/components/MediaCard";
import ContentRow from "@/components/ContentRow";
import CatalogNotice from "@/components/CatalogNotice";
import { SkeletonCards } from "@/components/CatalogSkeleton";

const genreOrder = ["drama","action","comedy","scifi","fantasy","crime","horror","adventure","animation","documentary","family","romance","mystery","kids"];
type SearchType = CatalogType | "all";
const uniqueTitles = (items: MediaItem[]) => [...new Map(items.filter(item => item.poster_path && (item.media_type === "movie" || item.media_type === "tv")).map(item=>[catalogKey(item),item])).values()];

export default function SearchPage(){
  const [params,setParams]=useSearchParams();
  const query=(params.get("q")||"").trim();
  const type:SearchType=params.get("type")==="movie"?"movie":params.get("type")==="tv"?"tv":"all";
  const availableGenres=genresFor("all");
  const genres=genreOrder.flatMap(key=>availableGenres.filter(g=>g.key===key));
  const genre=genres.find(g=>g.key===params.get("genre"));
  const [input,setInput]=useState(query);
  useEffect(()=>setInput(query),[query]);
  function update(next:{q?:string;type?:SearchType;genre?:string}){
    const updated=new URLSearchParams(params);
    for(const [key,value] of Object.entries(next)) {
      if(!value||(key==="type"&&value==="all"))updated.delete(key);else updated.set(key,value);
    }
    setParams(updated);
  }
  return <div className="min-h-screen bg-background mox-search-screen"><Navbar/>
    <main className="browse-page search-page mox-discovery-search">
      <h1 className="sr-only">Pesquisar no MOX</h1>
      <form role="search" className="search-page-field" onSubmit={event=>{event.preventDefault();update({q:input.trim()});}}>
        <Search size={25} aria-hidden="true"/>
        <TvTextInput data-tv-initial-focus aria-label="Pesquisar no catálogo" value={input} onValueChange={setInput} maxLength={100} placeholder="Encontre filmes, séries e muito mais"/>
        {input&&<button type="button" className="search-clear" aria-label="Limpar busca" onClick={()=>{setInput("");update({q:""});}}><X size={20} aria-hidden="true"/></button>}
        <button type="submit" className="search-go" aria-label="Pesquisar"><ArrowRight size={22} aria-hidden="true"/></button>
      </form>
      <div className="filter-pills search-page-filters mox-search-chips" role="group" aria-label="Filtrar por gênero ou tipo">
        <button onClick={()=>update({type:"all",genre:""})} aria-pressed={type==="all"&&!genre}>{query?"Todos":"Recomendados"}</button>
        <button onClick={()=>update({type:"movie",genre:""})} aria-pressed={type==="movie"&&!genre}>Filmes</button>
        <button onClick={()=>update({type:"tv",genre:""})} aria-pressed={type==="tv"&&!genre}>Séries</button>
        {genres.map(g=><button key={g.key} onClick={()=>update({type:"all",genre:g.key})} aria-pressed={genre?.key===g.key}>{g.label}</button>)}
      </div>
      <SearchResults key={`${query}|${type}|${genre?.key||""}`} query={query} type={type} genre={genre?.key||""} genreLabel={genre?.label}/>
    </main><SiteFooter/>
  </div>;
}

function SearchResults({query,type,genre,genreLabel}:{query:string;type:SearchType;genre:string;genreLabel?:string}){
  const recommended=!query&&type==="all"&&!genre;
  const [results,setResults]=useState<MediaItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false);
  const [page,setPage]=useState(1),[pages,setPages]=useState(1),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError(false);
    async function load(){
      if(query)return searchMulti(query,page);
      const sources=catalogSources({type,genre,year:"",rating:"",sort:"popular",q:""});
      const data=await Promise.allSettled(sources.map(source=>fetchCatalogSource(source,page)));
      const good=data.flatMap(result=>result.status==="fulfilled"?[result.value]:[]);
      if(!good.length && sources.length)throw new Error("Catálogo indisponível");
      return {results:good.flatMap(result=>result.results),total_pages:Math.max(0,...good.map(result=>result.total_pages))};
    }
    load().then(data=>{
      if(!active)return;
      setResults(old=>uniqueTitles(page===1?data.results:[...old,...data.results]));
      setPages(Math.min(500,data.total_pages));
    }).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[query,type,genre,page,attempt]);
  const selectedGenre=genresFor("all").find(g=>g.key===genre);
  const shown=results.filter(item=>(type==="all"||item.media_type===type)&&(!selectedGenre||selectedGenre[item.media_type as CatalogType].some(id=>item.genre_ids?.includes(id))));
  const more=page<pages&&!recommended;
  return <section className="mox-search-content" aria-busy={loading}>
    {error&&<CatalogNotice onRetry={()=>setAttempt(n=>n+1)}>{results.length?"A busca não carregou. Seus resultados anteriores foram preservados.":"Não conseguimos buscar agora. Confira sua conexão e tente novamente."}</CatalogNotice>}
    {!recommended&&<div className="search-summary"><h2>{query?<>Resultados para <strong>“{query}”</strong></>:genreLabel|| (type==="movie"?"Filmes populares":"Séries populares")}</h2>{!loading&&shown.length>0&&<span>{shown.length} títulos carregados</span>}</div>}
    {recommended?<>
      <ContentRow title="Séries populares" items={shown.filter(item=>item.media_type==="tv")} mediaType="tv" isLoading={loading&&!results.length} browseHref="/category/series"/>
      <ContentRow title="Filmes para descobrir" items={shown.filter(item=>item.media_type==="movie")} mediaType="filme" isLoading={loading&&!results.length} browseHref="/category/movies"/>
    </>:loading&&!results.length?<div className="media-grid" aria-label="Buscando títulos"><span className="sr-only" role="status">Buscando títulos</span><SkeletonCards count={12}/></div>:shown.length?<div className="media-grid">{shown.map(item=><MediaCard key={catalogKey(item)} item={item} type={item.media_type||"movie"}/>)}</div>:null}
    {!loading&&!shown.length&&!error&&<div className="library-empty"><Search size={32} aria-hidden="true"/><h2>{query?"Essa busca ainda não encontrou sua história.":"Nenhum título nesta seleção."}</h2><p>{more?"Carregue mais títulos ou escolha outro filtro.":"Tente outro nome ou explore outra categoria."}</p></div>}
    {more&&<div className="load-more"><button disabled={loading||error} onClick={()=>setPage(n=>n+1)}>{loading&&<Loader2 size={16} className="animate-spin"/>}{loading?"Buscando mais histórias":"Carregar mais resultados"}</button></div>}
  </section>;
}
