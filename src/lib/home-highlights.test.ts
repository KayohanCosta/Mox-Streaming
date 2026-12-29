import {expect,it} from 'vitest';
import {selectHomeHighlights} from './home-highlights';
import type {MediaItem} from './tmdb';
const item=(id:number,type:'tv'|'movie',backdrop='/image',overview='Sinopse'):MediaItem=>({id,media_type:type,...(type==='tv'?{name:`Série ${id}`}:{title:`Filme ${id}`}),backdrop_path:backdrop,poster_path:'/poster',overview,vote_average:8,popularity:10});
it('combines real cinema and series rankings, skips missing backgrounds and avoids duplicates',()=>{
 const movies=[item(9,'movie',null),item(1,'movie'),item(2,'movie'),item(3,'movie')];
 const trending=[item(9,'movie'),item(4,'tv'),item(5,'tv'),item(1,'movie')];
 expect(selectHomeHighlights(movies,trending).map(i=>i.id)).toEqual([1,4,2,5,3]);
 expect(selectHomeHighlights([],trending).map(i=>i.id)).toEqual([4,5,9,1]);
 expect(selectHomeHighlights(movies,[]).map(i=>i.id)).toEqual([1,2,3]);
});
it('prefers series with synopsis for the featured banner',()=>{
 expect(selectHomeHighlights([item(1,'movie')],[item(2,'tv','/image',''),item(3,'tv')]).map(i=>i.id)).toEqual([1,3,2]);
});
