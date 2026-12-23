import { useEffect, useRef } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { useCatalogBrowser } from '@/hooks/useCatalogBrowser';
import { BLOCK_PAGES, catalogKey, type CatalogFilters } from '@/lib/catalog-browser';
import { focusWithoutScroll, revealRemoteControl } from '@/lib/tv-navigation';
import CatalogNotice from './CatalogNotice';
import { SkeletonCards } from './CatalogSkeleton';
import MediaCard from './MediaCard';

export default function CatalogResults({filters,from,page,onMore,onClear,showSeasons=false,title='Títulos do catálogo',curated=false}:{filters:CatalogFilters;from:number;page:number;onMore:(next:number,from:number)=>void;onClear:()=>void;showSeasons?:boolean;title?:string;curated?:boolean}){
  const {items,loading,error,hasMore,retry}=useCatalogBrowser(filters,from,page,curated);
  const section=useRef<HTMLElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const lastBlock=useRef(from);
  const nextFocus=useRef<{keys:Set<string>;button:HTMLButtonElement}|null>(null);
  useEffect(()=>{if(lastBlock.current!==from){lastBlock.current=from;heading.current?.focus({preventScroll:true});heading.current?.scrollIntoView?.({block:'start'});}},[from]);
  useEffect(()=>{
    const pending=nextFocus.current;
    if(loading||!pending)return;
    nextFocus.current=null;
    if(document.activeElement!==pending.button&&document.activeElement!==document.body&&document.activeElement!==heading.current)return;
    // A controller activation follows the newly inserted cards, rather than
    // losing focus when the final load-more button disappears.
    const cards=Array.from(section.current?.querySelectorAll<HTMLAnchorElement>('.media-card > a')||[]);
    const next=cards.find(card=>!pending.keys.has(card.getAttribute('href')||''))||cards[cards.length-1]||heading.current;
    if(next){focusWithoutScroll(next);revealRemoteControl(next);}
  },[loading,items]);
  const nextBlock=page-from+1>=BLOCK_PAGES;
  return <section ref={section} className="catalog-results" aria-label={title}>
    <div className="catalog-results-heading"><h2 ref={heading} tabIndex={-1} data-section-heading>{title}<span className="heading-dot">.</span></h2><p role="status" aria-live="polite">{loading&&!items.length?'Carregando títulos…':`${items.length.toLocaleString('pt-BR')} ${items.length===1?'resultado carregado':'resultados carregados'}`}</p></div>
    {filters.q?<p className="catalog-results-note">Busca por “{filters.q}”. Gênero, nota e ordenação são aplicados aos resultados carregados da busca.</p>:filters.type==='all'&&filters.sort!=='popular'&&<p className="catalog-results-note">A ordenação combina filmes e séries carregados neste bloco.</p>}
    {error&&<CatalogNotice onRetry={retry}>{items.length?'Não foi possível carregar todos os títulos. Os resultados anteriores foram preservados.':'Não foi possível carregar os títulos.'}</CatalogNotice>}
    <div className="media-grid catalog-poster-grid" aria-busy={loading}>{items.map(item=><MediaCard key={catalogKey(item)} item={item} type={item.media_type!} showSeasons={showSeasons}/>)}{loading&&<SkeletonCards count={items.length?6:12}/>}</div>
    {!loading&&!error&&!items.length&&<div className="library-empty"><Search size={32} aria-hidden="true"/><h2>{hasMore?'Nenhum título neste bloco.':'Nenhum título nesta seleção.'}</h2><p>{hasMore?'Carregue mais resultados ou altere os filtros.':'Tente outra combinação de filtros.'}</p><button type="button" className="action-secondary" onClick={onClear}>Limpar filtros</button></div>}
    {(hasMore||loading&&items.length>0)&&<div className="load-more"><button type="button" aria-disabled={loading||error} onClick={event=>{if(loading||error)return;if(document.documentElement.dataset.input==='remote'||document.documentElement.classList.contains('tv-mode'))nextFocus.current={keys:new Set(items.map(item=>`/details/${item.media_type}/${item.id}`)),button:event.currentTarget};onMore(page+1,nextBlock?page+1:from);}}>{loading?'Carregando mais…':nextBlock?'Próximo bloco de resultados':'Carregar mais'} <ChevronRight size={18} aria-hidden="true"/></button></div>}
  </section>;
}
