import { useEffect, useState } from "react";
import { listSubtitles, loadSubtitle, subtitleLanguage, type SubtitleCue, type SubtitleOption } from "@/lib/subtitles";

export function usePlayerSubtitles(type:"movie"|"series", id:string|undefined, open:boolean, time:number){
  const [options,setOptions]=useState<SubtitleOption[]>([]);
  const [language,setLanguage]=useState("");
  const [track,setTrack]=useState<SubtitleOption|null>(null);
  const [cues,setCues]=useState<SubtitleCue[]>([]);
  const [status,setStatus]=useState("");
  const [loaded,setLoaded]=useState("");
  const [delay,setDelay]=useState(0);
  const [size,setSize]=useState(100);
  const [position,setPosition]=useState(5);
  useEffect(()=>{setOptions([]);setLanguage("");setTrack(null);setCues([]);setLoaded("");setStatus("");},[id,type]);
  useEffect(()=>{
    if(!open||!id||loaded===id)return;
    const controller=new AbortController();let active=true;const timer=setTimeout(()=>controller.abort(),10000);
    setStatus("Buscando legendas…");
    listSubtitles(type,id,controller.signal).then(items=>{if(!active||controller.signal.aborted)return;setOptions(items);setLoaded(id);setStatus(items.length?"":"Nenhuma legenda disponível.");}).catch(()=>{if(!active)return;if(!controller.signal.aborted)setStatus("Não foi possível carregar as legendas.");else setStatus("A consulta demorou demais. Reabra o menu para tentar novamente.");}).finally(()=>clearTimeout(timer));
    return()=>{active=false;controller.abort();clearTimeout(timer);};
  },[id,type,open,loaded]);
  useEffect(()=>{
    setCues([]); if(!track)return;
    const controller=new AbortController(); let active=true; const timer=setTimeout(()=>controller.abort(),10000);
    setStatus("Carregando legenda…");
    loadSubtitle(track,controller.signal).then(items=>{if(!controller.signal.aborted){setCues(items);setStatus("");}}).catch(()=>{if(active)setStatus("Esta versão não pôde ser carregada. Escolha outra.");}).finally(()=>clearTimeout(timer));
    return()=>{active=false;controller.abort();clearTimeout(timer);};
  },[track]);
  const languages=Array.from(new Set(options.map(o=>o.lang))).sort((a,b)=>{const rank=(v:string)=>v==="pob"?0:v==="eng"?1:v==="por"?2:3;return rank(a)-rank(b)||subtitleLanguage(a).localeCompare(subtitleLanguage(b),"pt-BR");});
  return {options,languages,language,track,status,delay,size,position,text:track?cues.filter(c=>time-delay>=c.start&&time-delay<c.end).map(c=>c.text).join("\n"):"",
    selectLanguage:(lang:string)=>{setLanguage(lang);setTrack(lang?options.find(o=>o.lang===lang)||null:null);},selectTrack:setTrack,setDelay,setSize,setPosition};
}
type Controls=ReturnType<typeof usePlayerSubtitles>;
export function SubtitlePanel({controls:c,available}:{controls:Controls;available:boolean}){
  return <div className="player-settings-panel mox-subtitles-panel" aria-label="Configurações de legendas" onClick={e=>e.stopPropagation()}>
    <section><h3>Idiomas</h3><div className="mox-subtitles-list"><button aria-pressed={!c.language} onClick={()=>c.selectLanguage("")}>Desativadas</button>{c.languages.map(lang=><button key={lang} aria-pressed={lang===c.language} onClick={()=>c.selectLanguage(lang)}>{subtitleLanguage(lang)}</button>)}</div></section>
    <section><h3>Versões disponíveis</h3><div className="mox-subtitles-list">{c.options.filter(o=>o.lang===c.language).map((o,i)=><button key={o.id} aria-pressed={o.id===c.track?.id} onClick={()=>c.selectTrack(o)}>{subtitleLanguage(o.lang)}<small>OpenSubtitles v3 · Versão {i+1}</small></button>)}{!c.language&&<p>Selecione um idioma.</p>}</div></section>
    <section><h3>Ajustes</h3>{([{label:"Sincronização",value:c.delay,step:0.25,min:-10,max:10,suffix:" s",set:c.setDelay},{label:"Tamanho",value:c.size,step:10,min:60,max:200,suffix:"%",set:c.setSize},{label:"Posição vertical",value:c.position,step:2,min:0,max:40,suffix:"%",set:c.setPosition}]).map(x=><div key={x.label} className="mox-subtitle-setting"><label>{x.label}</label><div><button aria-label={"Diminuir "+x.label.toLowerCase()} disabled={x.value<=x.min} onClick={()=>x.set(Math.max(x.min,x.value-x.step))}>−</button><output>{x.value}{x.suffix}</output><button aria-label={"Aumentar "+x.label.toLowerCase()} disabled={x.value>=x.max} onClick={()=>x.set(Math.min(x.max,x.value+x.step))}>+</button></div></div>)}</section>
    <p className="mox-subtitles-status" role="status">{!available?"Este título não possui identificação IMDb para buscar legendas.":c.status}</p>
  </div>;
}
