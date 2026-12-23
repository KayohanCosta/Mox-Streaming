import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { catalogSorts, genresFor, type CatalogFilters } from '@/lib/catalog-browser';

type Field='type'|'genre'|'year'|'rating'|'sort';
type Choice={value:string;label:string};
const fieldLabels:Record<Field,string>={type:'Tipo',genre:'Gênero',year:'Ano',rating:'Nota mínima',sort:'Ordenar'};
const types:Choice[]=[{value:'all',label:'Todos os tipos'},{value:'movie',label:'Filmes'},{value:'tv',label:'Séries'}];
function choices(field:Field,filters:CatalogFilters,curated=false):Choice[]{
  if(field==='type')return types;
  if(field==='genre')return [{value:'',label:'Todos os gêneros'},...genresFor(filters.type).map(g=>({value:g.key,label:g.label}))];
  if(field==='year')return [{value:'',label:'Todos os anos'},...Array.from({length:new Date().getFullYear()-1870+2},(_,i)=>{const year=String(new Date().getFullYear()+1-i);return {value:year,label:year};})];
  if(field==='rating')return [{value:'',label:curated&&!filters.q?'6+ / 10 (padrão)':'Qualquer nota'},...['5','6','7','8','9'].map(n=>({value:n,label:`${n}+ / 10`}))];
  return curated&&!filters.q ? catalogSorts.map(sort=>sort.value==='popular'?{...sort,label:'Relevância'}:sort) : catalogSorts;
}
export default function CatalogFilterBar({filters,onChange,onClear,fixedType=false,curated=false}:{filters:CatalogFilters;onChange:(next:CatalogFilters)=>void;onClear:()=>void;fixedType?:boolean;curated?:boolean}){
  const fields:Field[]=fixedType?['year','rating','sort']:['type','genre','year','rating','sort'];
  const [mode,setMode]=useState<Field|'all'|null>(null);
  const [field,setField]=useState<Field>('type');
  const [draft,setDraft]=useState(filters);
  const origin=useRef<HTMLElement|null>(null);
  const optionList=useRef<HTMLDivElement>(null);
  const open=(next:Field|'all',trigger:HTMLElement)=>{origin.current=trigger;setDraft(filters);setField(next==='all'?fields[0]:next);setMode(next);};
  const update=(value:string)=>{
    const next={...draft,[field]:value} as CatalogFilters;
    if(field==='type'&&!genresFor(next.type).some(g=>g.key===next.genre))next.genre='';
    setDraft(next);
    if(mode!=='all'){onChange(next);setMode(null);}
  };
  const active=fields.filter(f=>f==='type'?filters.type!=='all':f==='sort'?filters.sort!=='popular':!!filters[f]).length;
  return <div className="catalog-filter-bar" aria-label="Filtros do catálogo">
    <div className="catalog-filter-inline">{fields.map(f=><button type="button" key={f} className="catalog-filter-control" aria-haspopup="dialog" onClick={e=>open(f,e.currentTarget)}><span><small>{fieldLabels[f]}</small><strong>{choices(f,filters,curated).find(c=>c.value===filters[f])?.label||fieldLabels[f]}</strong></span><ChevronDown size={17} aria-hidden="true"/></button>)}</div>
    <button type="button" className="catalog-filter-mobile" aria-haspopup="dialog" onClick={e=>open('all',e.currentTarget)}><SlidersHorizontal size={19} aria-hidden="true"/> Filtros {active>0&&<span>{active}</span>}</button>
    <button type="button" className="catalog-clear" onClick={onClear}>Limpar filtros</button>
    <Dialog.Root open={mode!==null} onOpenChange={next=>{if(!next)setMode(null);}}>
      <Dialog.Portal><Dialog.Overlay className="catalog-filter-overlay"/><Dialog.Content aria-modal="true" className={`catalog-filter-dialog${mode==='all'?' is-sheet':''}`} onCloseAutoFocus={e=>{e.preventDefault();origin.current?.focus({preventScroll:true});}} onOpenAutoFocus={e=>{e.preventDefault();const chosen=optionList.current?.querySelector<HTMLElement>('[aria-pressed="true"]');chosen?.focus();chosen?.scrollIntoView?.({block:'nearest'});}}>
        <header><Dialog.Title>{mode==='all'?'Filtrar catálogo':fieldLabels[field]}</Dialog.Title><Dialog.Close asChild><button type="button" data-dialog-close aria-label="Fechar filtros"><X size={23}/></button></Dialog.Close></header>
        <Dialog.Description className="sr-only">Escolha as opções para refinar o catálogo.</Dialog.Description>
        {mode==='all'&&<div className="catalog-filter-tabs" aria-label="Escolher filtro">{fields.map(f=><button type="button" key={f} aria-pressed={field===f} onClick={()=>setField(f)}>{fieldLabels[f]}</button>)}</div>}
        <div ref={optionList} className={`catalog-filter-options${field==='year'?' is-years':''}`} aria-label={fieldLabels[field]}>
          {choices(field,draft,curated).map(option=><button type="button" key={option.value} aria-pressed={draft[field]===option.value} onClick={()=>update(option.value)}>{option.label}{draft[field]===option.value&&<Check size={17} aria-hidden="true"/>}</button>)}
        </div>
        {mode==='all'&&<footer><button type="button" onClick={()=>setDraft({...filters,type:fixedType?filters.type:'all',genre:'',year:'',rating:'',sort:'popular'})}>Limpar</button><button type="button" className="action-primary" onClick={()=>{onChange(draft);setMode(null);}}>Aplicar filtros</button></footer>}
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  </div>;
}
