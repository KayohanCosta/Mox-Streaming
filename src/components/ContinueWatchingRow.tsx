import MediaCard from "./MediaCard";
import { useRef } from 'react';
import { pageHomeShelf, revealHomeShelfCard } from '@/lib/home-shelf';
import { ChevronLeft,ChevronRight } from 'lucide-react';
import type { MediaItem } from '@/lib/tmdb';
import type { WatchProgressItem } from '@/hooks/useWatchProgress';

function ResumeCard({item}:{item:WatchProgressItem}){
 const media: MediaItem = {id:item.id,title:item.title,media_type:item.type,poster_path:item.poster_path,backdrop_path:item.backdrop_path || null,overview:"",vote_average:0,popularity:0};
 return <MediaCard item={media} type={item.type} href={`/details/${item.type}/${item.id}?resume=1`} progress={item.progress}
   label={`Continuar ${item.title}${item.type==="tv"?`, temporada ${item.season||1}, episódio ${item.episode||1}`:""}`}/>;
}

export default function ContinueWatchingRow({items}:{items:WatchProgressItem[]}){
 const row=useRef<HTMLDivElement>(null);const resumable=items.filter(x=>!x.completed&&x.progress<100);
 if(!resumable.length)return null;
 return <section className="catalog-section resume-section"><div className="section-heading"><div><span className="eyebrow">SEU PRÓXIMO PLAY ESTÁ AQUI</span><h2>Continue de onde parou<span className="heading-dot">.</span></h2></div><div className="row-arrows"><button aria-label="Assistidos anteriores" onClick={()=>pageHomeShelf(row.current, -1)}><ChevronLeft size={18}/></button><button aria-label="Próximos assistidos" onClick={()=>pageHomeShelf(row.current, 1)}><ChevronRight size={18}/></button></div></div><div ref={row} className="catalog-track scrollbar-hide" data-home-shelf onFocusCapture={e => revealHomeShelfCard(e.target)}>{resumable.map(item=><ResumeCard key={`${item.type}-${item.id}`} item={item}/>)}</div></section>;
}
