import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import Navbar from '@/components/Navbar';
import SiteFooter from '@/components/SiteFooter';
import TvTextInput from '@/components/TvTextInput';
import CatalogFilterBar from '@/components/CatalogFilterBar';
import CatalogResults from '@/components/CatalogResults';
import { readCatalogFilters, readCatalogRange, type CatalogFilters } from '@/lib/catalog-browser';
import './CatalogBrowser.css';

function toParams(params:URLSearchParams,filters:CatalogFilters){
  const next=new URLSearchParams(params);
  ['type','genre','year','rating','sort','q','page','from'].forEach(key=>next.delete(key));
  if(filters.type!=='all')next.set('type',filters.type);
  if(filters.genre)next.set('genre',filters.genre);
  if(filters.year)next.set('year',filters.year);
  if(filters.rating)next.set('rating',filters.rating);
  if(filters.sort!=='popular')next.set('sort',filters.sort);
  if(filters.q)next.set('q',filters.q);
  return next;
}
export default function AcervoPage(){
  const [params,setParams]=useSearchParams();
  const filters=readCatalogFilters(params);
  const {from,page}=readCatalogRange(params);
  const [input,setInput]=useState(filters.q);
  useEffect(()=>setInput(filters.q),[filters.q]);
  const change=(next:CatalogFilters)=>setParams(toParams(params,next));
  const clear=()=>{setInput('');change({type:'all',genre:'',year:'',rating:'',sort:'popular',q:''});};
  const more=(nextPage:number,nextFrom:number)=>{const next=new URLSearchParams(params);next.set('page',String(nextPage));if(nextFrom>1)next.set('from',String(nextFrom));else next.delete('from');setParams(next);};
  return <div className="min-h-screen bg-background acervo-browser"><Navbar/><main className="browse-page catalog-library">
    <header className="catalog-library-header"><div><h1>Acervo<span className="heading-dot">.</span></h1><p>Encontre seu próximo favorito entre filmes e séries.</p></div>
      <form role="search" aria-label="Buscar no acervo" className="catalog-search" onSubmit={event=>{event.preventDefault();change({...filters,q:input.trim()});}}><Search size={20} aria-hidden="true"/><TvTextInput value={input} onValueChange={setInput} maxLength={100} aria-label="Buscar no acervo" placeholder="Buscar título"/><button type="submit" aria-label="Pesquisar no acervo"><ArrowRight size={20}/></button></form>
    </header>
    <CatalogFilterBar filters={filters} onChange={change} onClear={clear} curated/>
    <CatalogResults filters={filters} page={page} from={from} onMore={more} onClear={clear} title="Resultados" curated/>
  </main><SiteFooter/></div>;
}
