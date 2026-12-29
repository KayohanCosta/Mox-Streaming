import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {MemoryRouter,Route,Routes} from "react-router-dom";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import DetailsPage from "./DetailsPage";
vi.mock("@/components/Navbar",()=>({default:()=>null}));
vi.mock("@/components/ContentRow",()=>({default:()=>null}));
vi.mock("@/lib/tmdb",async importOriginal=>({...await importOriginal<typeof import("@/lib/tmdb")>(),
 fetchDetails:vi.fn(async()=>({id:84958,name:"Loki",original_name:"Loki",first_air_date:"2021-01-01",poster_path:null,backdrop_path:null,overview:"",vote_average:8,genres:[],credits:{crew:[],cast:[]},seasons:[{season_number:1,episode_count:2},{season_number:2,episode_count:1}]})),
 fetchSeasonEpisodes:vi.fn(async(_id:number,s:number)=>(s===1?[1,2]:[1]).map(e=>({id:s*10+e,episode_number:e,name:`Episódio ${e}`,overview:"",still_path:null,air_date:"2021-01-01",vote_average:8}))),
 fetchVideos:vi.fn(async()=>[]),fetchOriginalTrailer:vi.fn(async()=>null),fetchCinemaAvailability:vi.fn(async()=>false),fetchSimilar:vi.fn(async()=>[]),fetchCertification:vi.fn(async()=>"14")
}));
beforeEach(()=>{localStorage.clear();vi.clearAllMocks();});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it("shows Trailer without a language disclaimer and refreshes episodes from the season picker", async () => {
 const tmdb = await import('@/lib/tmdb');
 vi.mocked(tmdb.fetchOriginalTrailer).mockResolvedValueOnce({key:'original-trailer',version:'original'});
 render(<MemoryRouter initialEntries={['/details/tv/84958']}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
 await waitFor(() => expect(screen.getByRole('button',{name:'Trailer'})).toHaveAttribute('aria-busy','false'));
 expect(screen.queryByText(/Trailer internacional|Trailer oficial sem versão/)).not.toBeInTheDocument();
 fireEvent.keyDown(screen.getByRole('combobox',{name:'Selecionar temporada: Temporada 1'}),{key:'Enter'});
 fireEvent.keyDown(await screen.findByRole('option',{name:'Temporada 2'}),{key:'Enter'});
 await waitFor(() => expect(tmdb.fetchSeasonEpisodes).toHaveBeenCalledWith(84958,2));
 expect(screen.getByRole('combobox',{name:'Selecionar temporada: Temporada 2'})).toBeInTheDocument();
});
it('lists episodes as information and offers the official platforms instead of playback', async () => {
 const {container}=render(<MemoryRouter initialEntries={['/details/tv/84958']}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
 expect(await screen.findByRole('article',{name:'Episódio 2: Episódio 2'})).toBeInTheDocument();
 expect(screen.queryByRole('link',{name:'Assistir'})).not.toBeInTheDocument();
 const platforms=screen.getByRole('button',{name:'Onde assistir'});
 expect(platforms).toHaveClass('detail-action-primary');
 fireEvent.click(platforms);
 expect(await screen.findByRole('dialog',{name:'Loki'})).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:'Onde assistir'})).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Fechar detalhes'}));
 await waitFor(()=>expect(platforms).toHaveFocus());
 expect(container.querySelector('video,iframe')).toBeNull();
});

it("opens the progress actions outside the hero so the menu is not clipped",async()=>{
 localStorage.setItem('watch_progress',JSON.stringify([{id:84958,type:'tv',title:'Loki',poster_path:null,season:1,episode:2,currentTime:321,progress:32,language:'pt',updatedAt:Date.now()}]));
 const {container}=render(<MemoryRouter initialEntries={['/details/tv/84958']}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
 const trigger=await screen.findByRole('button',{name:/Mais op/});
 trigger.focus();
 fireEvent.keyDown(trigger,{key:'Enter'});
 const menu=await screen.findByRole('menu');
 expect(container.querySelector('.premium-detail-hero')).not.toContainElement(menu);
 expect(screen.getByRole('menuitem',{name:'Reiniciar'})).toBeInTheDocument();
 expect(screen.getByRole('menuitem',{name:'Remover dos Assistidos'})).toBeInTheDocument();
 fireEvent.keyDown(menu,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('menu')).not.toBeInTheDocument());
 await waitFor(()=>expect(trigger).toHaveFocus());
});

it("keeps the progress menu visible even for titles without watch history",async()=>{
 render(<MemoryRouter initialEntries={['/details/tv/84958']}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
 const trigger=await screen.findByRole('button',{name:/Mais op/});
 trigger.focus();
 fireEvent.keyDown(trigger,{key:'Enter'});
 expect(await screen.findByRole('menu')).toBeInTheDocument();
 expect(screen.getByRole('menuitem',{name:'Reiniciar'})).toHaveAttribute('aria-disabled','true');
 expect(screen.getByRole('menuitem',{name:'Remover dos Assistidos'})).toHaveAttribute('aria-disabled','true');
});
