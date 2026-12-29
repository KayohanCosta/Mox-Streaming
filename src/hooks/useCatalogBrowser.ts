import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogSources, fetchCatalogSource, selectCatalogItems, type CatalogFilters, type CatalogSource } from '@/lib/catalog-browser';
import type { MediaItem } from '@/lib/tmdb';

type Shelf = { items:MediaItem[]; loading:boolean; error:boolean };
export function useCatalogShelf(source:CatalogSource, enabled=true) {
  const [state,setState]=useState<Shelf>({items:[],loading:true,error:false});
  const [attempt,retry]=useState(0);
  const {endpoint,type}=source;
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    setState(old=>({...old,loading:true,error:false}));
    fetchCatalogSource({endpoint,type}).then(data=>{if(active)setState({items:data.results,loading:false,error:false});},()=>{if(active)setState(old=>({...old,loading:false,error:true}));});
    return()=>{active=false;};
  },[enabled,endpoint,type,attempt]);
  return {...state,retry:()=>retry(n=>n+1)};
}

type Batch = Awaited<ReturnType<typeof fetchCatalogSource>>;
/** Progressive page blocks, bounded in the UI; a URL can restore the exact block after details. */
export function useCatalogBrowser(filters:CatalogFilters,from:number,page:number,curated=false) {
  const signature=JSON.stringify({filters,curated});
  const sources=useMemo(()=>catalogSources(filters,curated),[signature]);
  const cache=useRef<{signature:string;pages:Map<string,Batch>}>({signature,pages:new Map()});
  if(cache.current.signature!==signature)cache.current={signature,pages:new Map()};
  const [state,setState]=useState<{identity:string;items:MediaItem[];loading:boolean;error:boolean;hasMore:boolean}>({identity:'',items:[],loading:true,error:false,hasMore:false});
  const [attempt,retry]=useState(0);
  const identity=`${signature}:${from}:${page}`;
  useEffect(()=>{
    let active=true;
    const pages=cache.current.pages;
    const key=(source:CatalogSource,n:number)=>`${source.type}:${n}`;
    const snapshot=(loading:boolean,error:boolean)=>{
      if(!active)return;
      const result:MediaItem[]=[];
      let hasMore=false;
      for(const source of sources){
        for(let n=from;n<=page;n++){const data=pages.get(key(source,n));if(data)result.push(...data.results);}
        const last=Array.from(pages.entries()).filter(([k])=>k.startsWith(`${source.type}:`)).map(([,data])=>data.total_pages);
        if(last.some(total=>total>page))hasMore=true;
      }
      setState({identity,items:selectCatalogItems(result,filters,curated),loading,error,hasMore});
    };
    snapshot(true,false);
    async function run(){
      for(let n=from;n<=page;n++){
        if(!active)return;
        const results=await Promise.all(sources.map(async source=>{
          if(pages.has(key(source,n)))return true;
          const prior=pages.get(key(source,n-1));
          if(prior&&prior.total_pages<n){pages.set(key(source,n),{results:[],total_pages:prior.total_pages});return true;}
          try{const data=await fetchCatalogSource(source,n);pages.set(key(source,n),data);return true;}catch{return false;}
        }));
        if(!active)return;
        // Preserve successful sources and allow the failed request to retry.
        if(results.some(ok=>!ok)){snapshot(false,true);return;}
        snapshot(n<page,false);
      }
    }
    void run();
    return()=>{active=false;};
  },[identity,attempt]);
  // Retain the old cards while the next page is scheduled (not across different filters).
  const current=state.identity===identity?state:{identity,items:state.identity.startsWith(`${signature}:${from}:`)?state.items:[],loading:true,error:false,hasMore:false};
  return {...current,retry:()=>retry(n=>n+1)};
}
