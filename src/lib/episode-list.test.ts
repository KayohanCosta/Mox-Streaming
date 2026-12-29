import { expect, it } from 'vitest';
import { completeEpisodeList } from './episode-list';
import type { Episode } from './tmdb';
const first:Episode={id:1,episode_number:1,name:'Nome do TMDB',overview:'Sinopse',still_path:null,vote_average:8,air_date:'2026-12-20'};
const now = new Date('2026-12-29T17:00:00Z');
it('continues a single-season novela when TMDB has only the first chapter',()=>{
 const sources=[1,2,3].map(episode=>({season:null,episode,language:'pt' as const,page_url:`/observed-${episode}`}));
 const list=completeEpisodeList([first],sources,1,1,now);
 expect(list.map(e=>e.episode_number)).toEqual([1,2,3]);expect(list[0]).toBe(first);
});
it('does not assign absolute anime numbering to ambiguous seasons',()=>{
 const sources=[{season:null,episode:24,language:'pt' as const,page_url:'/observed'}];
 expect(completeEpisodeList([first],sources,2,3,now)).toEqual([first]);
});
it('shows only released episodes and never restores scheduled ones from sources',()=>{
 const metadata = [first, ...['2026-12-29','2027-01-03','2027-01-10',undefined].map((air_date,i)=>({...first,id:i+2,episode_number:i+2,air_date}))];
 const sources=[{season:1,episode:3,language:'pt' as const,page_url:'/observed-3'}];
 expect(completeEpisodeList(metadata,sources,1,1,now).map(e=>e.episode_number)).toEqual([1,2]);
});
it('uses an observed source for undated metadata, not an unconfirmed placeholder',()=>{
 const metadata = [{...first,air_date:undefined},{...first,id:2,episode_number:2,air_date:undefined}];
 const sources=[{season:1,episode:1,language:'pt' as const,page_url:'/observed-1'}];
 expect(completeEpisodeList(metadata,sources,1,1,now)).toEqual([metadata[0]]);
});
it('does not release tomorrow episodes early at UTC midnight',()=>{
 const episode = {...first,air_date:'2026-12-30'};
 expect(completeEpisodeList([episode],[],1,1,new Date('2026-12-30T01:30:00Z'))).toEqual([]);
 expect(completeEpisodeList([episode],[],1,1,new Date('2026-12-30T03:00:00Z'))).toEqual([episode]);
});
