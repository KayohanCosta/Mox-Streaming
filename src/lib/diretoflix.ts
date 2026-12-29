import type { MovieLanguage, MovieLanguageOption } from "./redecanais";
import type { ResolvedStream } from "@/components/IPTVPlayer";
const MANIFEST=import.meta.env.VITE_DIRETOFLIX_MANIFEST_URL || "";
export const diretoflixEnabled=!!MANIFEST;
export type AddonSource={url:string;format:"hls"|"mp4";language:MovieLanguage;name:string;quality:number|null};
type AddonStream={url?:unknown;name?:unknown;title?:unknown;description?:unknown;quality?:unknown;language?:unknown;audioLanguage?:unknown;behaviorHints?:{proxyHeaders?:unknown;notWebReady?:boolean};externalUrl?:unknown;infoHash?:unknown};
const normalize=(s:unknown)=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function selectAddonSources(data:unknown,original?:string):AddonSource[]{
  if(!Array.isArray(data))return [];
  const seen=new Set<string>();const list:AddonSource[]=[];
  for(const raw of data){
    if(!raw||typeof raw!=="object")continue;
    const s=raw as AddonStream;
    if(s.externalUrl||s.infoHash||s.behaviorHints?.notWebReady||s.behaviorHints?.proxyHeaders||typeof s.url!=="string")continue;
    let u:URL;try{u=new URL(s.url);}catch{continue;}
    if(u.protocol!=="https:"||u.username||u.password)continue;
    const text=normalize([s.name,s.title,s.description,s.quality].filter(Boolean).join(" "));
    const format=/\.m3u8$/i.test(u.pathname)?"hls":/\.mp4$/i.test(u.pathname)?"mp4":/\bhls\b/.test(text)?"hls":/\bmp4\b/.test(text)?"mp4":null;if(!format)continue;
    const quality= /\b(?:full[ -]?hd|fhd)\b/.test(text)?1080:Number(text.match(/\b(1444|1440|1080|900|720|576|540|480|460|360|240|144)p?\b/)?.[1])||null;
    if(!quality && /\b(?:2160p?|4k|uhd)\b/.test(text))continue;
    const audio=normalize(s.audioLanguage||s.language);
    const isBR=/^(pt[-_]br|pob)$/.test(audio)||(/\b(?:pt[- ]?br|portugues (?:do )?brasil)\b/.test(text)&&/\bdublad[oa]\b|audio.{0,12}(?:pt[- ]?br|portugues)/.test(text));
    const isEN=/^(en(?:[-_][a-z]{2})?|eng|english|ingles)$/.test(audio)||/audio.{0,15}\b(?:ingles|english|en-us|en-gb)\b/.test(text)||(original==="en"&&/\b(?:audio original|legendad[oa])\b/.test(text)&&!/\bdublad[oa]\b/.test(text));
    if(!isBR&&!isEN)continue;
    for(const language of ([...(isBR?["pt"]:[]),...(isEN?["en"]:[])] as MovieLanguage[])){
      const key=language+":"+u.href;if(seen.has(key))continue;seen.add(key);const provider=typeof s.name==="string"?s.name.trim().slice(0,100):"DiretoFlix";list.push({url:u.href,format,language,quality,name:provider||"DiretoFlix"});
    }
  }
  const rank=(q:number|null)=>q===null?-1:q<=1080?q:0;
  return list.sort((a,b)=>rank(b.quality)-rank(a.quality));
}
export type AddonBlockedSource={name:string;reason:'headers_required'|'not_web_ready'|'external_only'|'invalid_url'|'format_or_language'};
export function readBlockedSources(value:unknown):AddonBlockedSource[]{
  if(!Array.isArray(value))return [];
  return value.filter((v):v is AddonBlockedSource=>!!v&&typeof v.name==='string'&&['headers_required','not_web_ready','external_only','invalid_url','format_or_language'].includes(v.reason)).slice(0,80).map(v=>({name:v.name.slice(0,100),reason:v.reason}));
}
export type AddonLookup={items:AddonSource[];restricted:number;blocked:AddonBlockedSource[]};
const cache=new Map<string,{result:AddonLookup;until:number}>();
export async function diretoflixLookup(type:"movie"|"series",id:string,original?:string,signal?:AbortSignal,refresh=false):Promise<AddonLookup>{
  if(!MANIFEST||!(/^(tt\d+|tmdb:\d+)(?::\d+:\d+)?$/.test(id)))return {items:[],restricted:0,blocked:[]};
  const root=new URL(MANIFEST);if(root.protocol!=="https:"||root.username||root.password||!root.pathname.endsWith("/manifest.json"))throw Error("Configuração do addon inválida.");
  const key=type+":"+id+":"+original;const cached=cache.get(key);if(!refresh&&cached&&cached.until>Date.now())return cached.result;
  const c=new AbortController();const abort=()=>c.abort();signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)c.abort();const timer=setTimeout(abort,25000);
  try{
    const endpoint=import.meta.env.DEV ? "/api/diretoflix/stream/"+type+"/"+id+".json"+(refresh?"?refresh=1":"") : new URL("stream/"+type+"/"+id+".json",root);
    const res=await fetch(endpoint,{signal:c.signal,credentials:"omit",mode:"cors",cache:refresh?"no-store":"default"});if(!res.ok)throw Error("Fonte indisponível.");
    const body=await res.json();const items=selectAddonSources(body.streams,original);
    const blocked=readBlockedSources(body.blocked);
    // Also describe any direct entries excluded by the current language/format rules.
    const playableUrls=new Set(items.map(item=>item.url));
    if(Array.isArray(body.streams))for(const raw of body.streams.slice(0,80)){
      if(!raw||typeof raw!=="object"||typeof raw.name!=="string")continue;
      let href="";try{href=new URL(raw.url).href;}catch{/* Unrecognized entry. */}
      if(!playableUrls.has(href))blocked.push({name:raw.name.slice(0,100),reason:"format_or_language"});
    }
    const restricted=blocked.length;
    const result={items,restricted,blocked};
    if(cache.size>64)cache.delete(cache.keys().next().value!);cache.set(key,{result,until:Date.now()+(items.length?60_000:5_000)});return result;
  }finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);}
}
export async function diretoflixSources(type:"movie"|"series",id:string,original?:string,signal?:AbortSignal):Promise<AddonSource[]>{
  return (await diretoflixLookup(type,id,original,signal)).items;
}
export function addonAudioOptions(items:AddonSource[]):MovieLanguageOption[]{
  return (["pt","en"] as const).map(id=>({id,available:items.some(s=>s.language===id),label:id==="pt"?"Português (Brasil)":"Inglês",version:id==="pt"?"dublado":"legendado",audio_language:id}));
}
export function selectAddonStream(items:AddonSource[],language:MovieLanguage):ResolvedStream {
  const [first,...rest]=items.filter(item=>item.language===language);
  if(!first)throw Error("Não há fonte compatível com o navegador neste idioma.");
  return {...first,fallbacks:rest};
}
