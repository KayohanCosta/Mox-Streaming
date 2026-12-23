import { useEffect, useState, type RefObject } from 'react';

/** Lazy sections/cards with a scroll fallback for older television browsers. */
export default function useNearViewport(ref:RefObject<HTMLElement>, enabled=true,margin=400) {
  const [near,setNear]=useState(false);
  useEffect(()=>{
    if(!enabled||near||!ref.current)return;
    const element=ref.current;
    if(typeof window.IntersectionObserver==='function'){
      const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:`${margin}px`});
      observer.observe(element);
      return()=>observer.disconnect();
    }
    const check=()=>{const rect=element.getBoundingClientRect();if(rect.top<window.innerHeight+margin&&rect.bottom>-margin&&rect.left<window.innerWidth+margin&&rect.right>-margin)setNear(true);};
    check();
    window.addEventListener('scroll',check,true);window.addEventListener('resize',check);
    return()=>{window.removeEventListener('scroll',check,true);window.removeEventListener('resize',check);};
  },[enabled,near,margin,ref]);
  return near;
}
