export type SubtitleOption = { id: string; lang: string; url: string };
export type SubtitleCue = { start: number; end: number; text: string };
const BASE = import.meta.env.VITE_OPENSUBTITLES_MANIFEST_URL || "";
export const subtitleLanguage = (lang: string) => ({ pob:"Português (Brasil)", por:"Português (Portugal)", eng:"Inglês", spa:"Espanhol", fra:"Francês", deu:"Alemão", ita:"Italiano", jpn:"Japonês", ara:"Árabe", bul:"Búlgaro", cat:"Catalão" } as Record<string,string>)[lang] || (()=>{try{return new Intl.DisplayNames(["pt-BR"],{type:"language"}).of(lang)||lang;}catch{return lang;}})();
export function subtitleMediaId(imdb: string | undefined, season?: number, episode?: number) {
  if (!imdb || !/^tt\d+$/.test(imdb)) return undefined;
  if (season === undefined && episode === undefined) return imdb;
  return Number.isSafeInteger(season)&&season!>=0&&Number.isSafeInteger(episode)&&episode!>0 ? [imdb,season,episode].join(":") : undefined;
}
function secureUrl(value: unknown) { try { const u=new URL(String(value));return u.protocol==="https:"&&!u.username&&!u.password?u:null; }catch{return null;} }
export async function listSubtitles(type: "movie" | "series", id: string, signal?: AbortSignal): Promise<SubtitleOption[]> {
  if (!BASE || !/^tt\d+(?::\d+:\d+)?$/.test(id)) return [];
  const root=secureUrl(BASE); if(!root || !root.pathname.endsWith("/manifest.json")) return [];
  const url=new URL("subtitles/"+type+"/"+id+".json",root);
  const res=await fetch(url,{signal,credentials:"omit",mode:"cors"});if(!res.ok)throw Error("Não foi possível consultar as legendas.");
  const data=await res.json(); const found=new Set<string>();
  return (Array.isArray(data.subtitles)?data.subtitles:[]).filter((s:SubtitleOption)=>{
    const u=secureUrl(s?.url);if(!u||!/^subs\d*\.strem\.io$/.test(u.hostname)||typeof s.id!=="string"||typeof s.lang!=="string"||found.has(s.id))return false;found.add(s.id);return true;
  }).slice(0,300);
}
function seconds(value: string) {
  const m=value.match(/^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})$/);if(!m)return NaN;
  return Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000;
}
export function parseSubtitle(text: string): SubtitleCue[] {
  const cues:SubtitleCue[]=[];
  for(const block of text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split(/\n\s*\n/)){
    const lines=block.split("\n");const i=lines.findIndex(v=>v.includes("-->"));if(i<0)continue;
    const m=lines[i].trim().match(/^(\S+)\s+-->\s+(\S+)/);if(!m)continue;
    const start=seconds(m[1]),end=seconds(m[2]);const caption=lines.slice(i+1).join("\n").replace(/<[^>]*>/g,"").replace(/\{\\[^}]*\}/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim();
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&caption)cues.push({start,end,text:caption});
  }
  return cues.sort((a,b)=>a.start-b.start);
}
export async function loadSubtitle(option: SubtitleOption, signal?: AbortSignal) {
  const u=secureUrl(option.url);if(!u||!/^subs\d*\.strem\.io$/.test(u.hostname))throw Error("Origem de legenda inválida.");
  const res=await fetch(u,{signal,credentials:"omit",mode:"cors"});if(!res.ok)throw Error("Legenda indisponível.");
  const text=await res.text(); if(text.length>2_000_000)throw Error("Legenda muito grande.");
  const cues=parseSubtitle(text);if(!cues.length)throw Error("Formato de legenda não compatível.");return cues;
}
