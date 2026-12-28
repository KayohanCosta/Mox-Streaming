import CatalogImage from "./CatalogImage";
import { useEffect, useRef, useState } from "react";
import { prepareMovieStream } from "@/lib/redecanais";
import { redeMuviMovieAPI } from "@/lib/redemuvi";
import { useTitleAvailability } from "@/lib/titleAvailability";
import SaveTitleButton from "./SaveTitleButton";
import { Link } from "react-router-dom";
import { Film, Play, Star } from "lucide-react";
import { MediaItem, getTitle, getYear, getRating, posterUrl, backdropUrl, tmdbSrcSet, fetchEditorialArtwork } from "@/lib/tmdb";
import { genresFor } from '@/lib/catalog-browser';
import useNearViewport from '@/hooks/useNearViewport';

let intentPreparation:Promise<unknown>|undefined;
let lastIntent=0;
type CardProps = { item: MediaItem; type: string; rank?: number; unavailable?: boolean; showSeasons?: boolean; href?: string; label?: string; posterSrc?: string; progress?: number; variant?: 'poster' | 'horizontal' };

export default function MediaCard(props: CardProps) {
  return props.variant === 'horizontal' ? <HorizontalMediaCard {...props} /> : <PosterMediaCard {...props} />;
}

function HorizontalMediaCard({ item, type, href, label }: CardProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  const near = useNearViewport(ref, true, 100, true);
  const [artwork, setArtwork] = useState<{logo: string | null; embeddedTitle: boolean} | null>(null);
  const [logoReady, setLogoReady] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    if (!near || !imageReady || imageFailed) return;
    let active = true;
    void fetchEditorialArtwork(item).then(data => { if (active) setArtwork(data); }).catch(() => {});
    return () => { active = false; };
  }, [near, imageReady, imageFailed, item.id, item.media_type, item.backdrop_path]);
  const title = getTitle(item);
  const year = getYear(item);
  const embedded = !imageFailed && artwork?.embeddedTitle;
  return <Link ref={ref} to={href || '/details/' + type + '/' + item.id}
      className="editorial-card horizontal-title-card" aria-label={label || title}>
    <CatalogImage className="editorial-backdrop" src={backdropUrl(item.backdrop_path, 'w780')} srcSet={tmdbSrcSet(backdropUrl(item.backdrop_path, 'w780'), [300, 780, 1280])} sizes="(max-width: 700px) 68vw, (max-width: 1100px) 31vw, 24vw" alt="" width={780} height={439} onLoad={() => setImageReady(true)} onError={() => setImageFailed(true)}/>
    <span className="editorial-shade" aria-hidden="true" />
    <div className="editorial-copy" aria-hidden="true">
      {!embedded && <>
        {artwork?.logo && <img className={'editorial-title-logo' + (logoReady ? ' is-ready' : '')} src={artwork.logo} alt="" decoding="async" onLoad={() => setLogoReady(true)} onError={() => setLogoReady(false)} />}
        {!logoReady && <h3>{title}</h3>}
      </>}
      <p>{[year, type === 'movie' ? 'Filme' : 'Série'].filter(Boolean).join(' · ')}</p>
    </div>
    <span className="editorial-play" aria-hidden="true"><Play size={17} fill="currentColor"/></span>
  </Link>;
}

function PosterMediaCard({ item, type, rank, unavailable = false, showSeasons = false, href, label, posterSrc, progress }: CardProps) {
  const [failedPoster,setFailedPoster]=useState<string|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>>();
  const canPrepare = type === "movie" && !unavailable && !redeMuviMovieAPI;
  const title = getTitle(item);
  const destination = href || `/details/${type}/${item.id}`;
  const source = posterSrc || (item.poster_path ? (/^https?:\/\//i.test(item.poster_path) ? item.poster_path : posterUrl(item.poster_path)) : "");
  const year = getYear(item);
  const genre = genresFor(type === "movie" ? "movie" : "tv").find(value => value[type === "movie" ? "movie" : "tv"].includes(item.genre_ids?.[0]))?.label;
  const score = Number.isFinite(item.vote_average) && item.vote_average > 0 ? getRating(item) : null;
  const seasons = showSeasons && item.number_of_seasons ? `, ${item.number_of_seasons} ${item.number_of_seasons === 1 ? "temporada" : "temporadas"}` : "";
  const accessibleName = label || (rank ? `${rank}º lugar: ${title}${score !== null ? `, avaliação ${score}%` : ""}` : title + seasons);
  // Availability is only needed for speculative playback preparation, so
  // do not compete with poster downloads for every visible movie.
  const [intent,setIntent]=useState(false);
  const status=useTitleAvailability(type,item.id,canPrepare && intent);
  const cancel=()=>{clearTimeout(timer.current);setIntent(false);};
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const prepare=()=>{clearTimeout(timer.current);if(canPrepare)timer.current=setTimeout(()=>setIntent(true),650);};
  useEffect(()=>{
    if(!canPrepare||!intent||status!=="available"||intentPreparation||Date.now()-lastIntent<15_000)return;
    lastIntent=Date.now();
    intentPreparation=prepareMovieStream(item.id,"pt").catch(()=>{}).finally(()=>{intentPreparation=undefined;});
  },[canPrepare,intent,status,item.id]);
  return <article onMouseEnter={prepare} onMouseLeave={cancel} onFocus={prepare} onBlur={cancel}
    className={`media-card group unified-card${rank ? ` ranked-card${rank === 10 ? " ranked-card-double" : ""}` : ""}`}>
    <Link to={destination} className="media-card-link" aria-label={accessibleName}>
      {rank && <span className="rank-badge" aria-hidden="true">{String(rank)}</span>}
      <div className="media-card-art">
        {!source || failedPoster === source ? <div className="media-card-art-fallback" aria-hidden="true"><Film size={30}/><strong>{title}</strong></div> :
          <CatalogImage key={source} src={source} srcSet={tmdbSrcSet(source, [185,342,500])} sizes="(max-width: 500px) 45vw, (max-width: 700px) 31vw, (max-width: 1100px) 24vw, (max-width: 1700px) 15vw, 270px" alt={title} width={500} height={750} onError={()=>setFailedPoster(source)} />}
        <div className="media-card-preview title-preview" aria-hidden="true">
          <strong>{title}</strong>
          <div className="title-preview-meta">{year && <span>{year}</span>}{genre && <span>{genre}</span>}{score !== null && <span className="title-preview-score"><Star size={12} fill="currentColor" /> {score}%</span>}</div>
          {progress !== undefined && <span className="title-preview-progress"><span style={{width:`${Math.max(0,Math.min(100,progress))}%`}}/></span>}
        </div>
      </div>
    </Link>
    <div className="title-card-actions">
      <Link to={destination} className="card-watch-link" aria-label={href?.includes("resume=1") ? `Continuar ${title}` : `Ver opções para assistir a ${title}`} title={href?.includes("resume=1") ? "Continuar assistindo" : "Onde assistir"}><Play size={15} fill="currentColor" aria-hidden="true"/></Link>
      <SaveTitleButton item={item} type={type==="movie"?"movie":"tv"} compact/>
    </div>
    <span className="card-focus-title" aria-hidden="true">{title}</span>
  </article>;
}
