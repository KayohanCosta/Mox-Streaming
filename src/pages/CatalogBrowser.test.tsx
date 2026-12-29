import { cleanup,fireEvent,render,screen,waitFor,within } from '@testing-library/react';
import { MemoryRouter,Route,Routes,useLocation,useNavigate } from 'react-router-dom';
import { afterEach,beforeEach,expect,it,vi } from 'vitest';
import CategoryPage from './CategoryPage';
import AcervoPage from './AcervoPage';
import { fetchCategory, type MediaItem } from '@/lib/tmdb';
vi.mock('@/components/Navbar',()=>({default:()=>null}));
vi.mock('@/components/SiteFooter',()=>({default:()=>null}));
vi.mock('@/components/MediaCard',()=>({default:({item,type,showSeasons}:{item:MediaItem;type:string;showSeasons?:boolean})=><a href={`/details/${type}/${item.id}`} data-seasons={showSeasons}>{item.title||item.name}</a>}));
vi.mock('@/lib/tmdb',async original=>({...await original<typeof import('@/lib/tmdb')>(),fetchCategory:vi.fn()}));
function item(type:'movie'|'tv',id:number,title:string):MediaItem{return {id,...(type==='movie'?{title,release_date:'2025-01-01'}:{name:title,first_air_date:'2025-01-01'}),poster_path:'/poster.jpg',backdrop_path:'/hero.jpg',overview:'Uma jovem enfrenta os desafios da vida em sua cidade.',vote_average:8.5,vote_count:120,popularity:10,genre_ids:[18]};}
function Location(){const location=useLocation(),navigate=useNavigate();return <><output data-testid="url">{location.pathname+location.search}</output><button onClick={()=>navigate(-1)}>Voltar</button></>;}
function mount(path:string){return render(<MemoryRouter initialEntries={[path]}><Location/><Routes><Route path="/category/:category" element={<CategoryPage/>}/><Route path="/acervo" element={<AcervoPage/>}/></Routes></MemoryRouter>);}
beforeEach(()=>{vi.mocked(fetchCategory).mockImplementation(async(endpoint,page=1)=>({results:[item(endpoint.includes('/tv')?'tv':'movie',page,`Título ${page}`)],total_pages:75}));});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('uses only the series endpoint, opens genre grid in the URL, and restores shelves on Back',async()=>{
 mount('/category/series');
 await screen.findByRole('heading',{name:/Em alta/});
 expect(screen.getByRole('heading',{name:/Novidades/})).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:/Mais bem avaliados/})).toBeInTheDocument();
 expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('trending/tv'),1);
 expect(vi.mocked(fetchCategory).mock.calls.every(([endpoint])=>endpoint.includes('/tv'))).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Drama'}));
 expect(screen.getByTestId('url')).toHaveTextContent('genre=drama');
 const grid=await screen.findByRole('region',{name:'Drama'});
 await waitFor(()=>expect(within(grid).getByRole('link',{name:'Título 1'})).toHaveAttribute('data-seasons','true'));
 fireEvent.click(screen.getByRole('button',{name:'Voltar'}));
 expect(await screen.findByRole('heading',{name:/Em alta/})).toBeInTheDocument();
});
it('restores a deep movie grid page and resets to page one when a year is chosen',async()=>{
 mount('/category/movies?view=grid&from=21&page=21');
 await screen.findByRole('link',{name:'Título 21'});
 expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('discover/movie'),21);
 fireEvent.click(screen.getByRole('button',{name:'Ano Todos os anos'}));
 const dialog=await screen.findByRole('dialog',{name:'Ano'});
 fireEvent.click(within(dialog).getByRole('button',{name:'2025'}));
 await waitFor(()=>expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('primary_release_year=2025'),1));
 expect(screen.getByTestId('url')).toHaveTextContent('year=2025');expect(screen.getByTestId('url')).not.toHaveTextContent('page=21');
});
it('loads both types without colliding IDs, accumulates pages, filters and restores URL on Back',async()=>{
 mount('/acervo');
 await waitFor(()=>expect(screen.getByText('2 resultados carregados')).toBeInTheDocument());
 expect(screen.getAllByRole('link',{name:'Título 1'}).map(a=>a.getAttribute('href'))).toEqual(['/details/movie/1','/details/tv/1']);
 fireEvent.click(screen.getByRole('button',{name:'Carregar mais'}));
 await screen.findByText('4 resultados carregados');
 expect(screen.getByTestId('url')).toHaveTextContent('page=2');
 fireEvent.click(screen.getByRole('button',{name:'Tipo Todos os tipos'}));
 fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button',{name:'Filmes'}));
 await screen.findByText('1 resultado carregado');
 expect(screen.getByTestId('url')).toHaveTextContent('type=movie');
 fireEvent.click(screen.getByRole('button',{name:'Voltar'}));
 await screen.findByText('4 resultados carregados');
 expect(screen.getByTestId('url')).toHaveTextContent('page=2');
});
it('submits catalog search to the URL and clears the query and filters together',async()=>{
 mount('/acervo?type=tv&rating=8');
 await screen.findByText('1 resultado carregado');
 fireEvent.change(screen.getByRole('textbox',{name:'Buscar no acervo'}),{target:{value:'Drama'}});
 fireEvent.click(screen.getByRole('button',{name:'Pesquisar no acervo'}));
 await waitFor(()=>expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('search/tv?'),1));
 expect(screen.getByTestId('url')).toHaveTextContent('q=Drama');
 fireEvent.click(screen.getByRole('button',{name:'Limpar filtros'}));
 await screen.findByText('2 resultados carregados');
 expect(screen.getByTestId('url')).toHaveTextContent('/acervo');expect(screen.getByRole('textbox',{name:'Buscar no acervo'})).toHaveValue('');
});
it('keeps the first catalog page when loading more fails and retries the missing page',async()=>{
  let failed=false;
  vi.mocked(fetchCategory).mockImplementation(async(_endpoint,page=1)=>{
    if(page===2&&!failed){failed=true;throw new Error('offline');}
    return {results:[item('movie',page,`Título ${page}`)],total_pages:3};
  });
  mount('/acervo?type=movie');
  await screen.findByText('1 resultado carregado');
  fireEvent.click(screen.getByRole('button',{name:'Carregar mais'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('resultados anteriores foram preservados');
  expect(screen.getByRole('link',{name:'Título 1'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Tentar novamente'}));
  await screen.findByText('2 resultados carregados');
  expect(screen.getByRole('link',{name:'Título 2'})).toBeInTheDocument();
});
it.each([
 ['anime','Animes','with_keywords','210024|222243','16'],
 ['doramas','Doramas','with_original_language','ko|ja|zh','18'],
 ['novelas','Novelas','with_origin_country','BR','10766'],
] as const)('uses the same streaming layout for %s without mixing genres or types',async(category,label,scopeKey,scopeValue,baseGenre)=>{
 vi.mocked(fetchCategory).mockImplementation(async(_endpoint,page=1)=>({results:[{...item('tv',page,`${label} ${page}`),genre_ids:[16,18,35,10766]}],total_pages:3}));
 mount(`/category/${category}`);
 expect(await screen.findByRole('heading',{name:`${label} 1`,level:1})).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:/Em alta/})).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:/Novidades/})).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:/Mais bem avaliados/})).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Comédia'}));
 const grid=await screen.findByRole('region',{name:'Comédia'});
 expect(await within(grid).findByRole('link',{name:`${label} 1`})).toHaveAttribute('data-seasons','true');
 expect(screen.getByTestId('url')).toHaveTextContent('genre=comedy');
 expect(vi.mocked(fetchCategory).mock.calls.every(([endpoint])=>endpoint.startsWith('discover/tv?')&&new URLSearchParams(endpoint.split('?')[1]).get(scopeKey)===scopeValue)).toBe(true);
 expect(vi.mocked(fetchCategory).mock.calls.some(([endpoint])=>new URLSearchParams(endpoint.split('?')[1]).get('with_genres')===`${baseGenre},35`)).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'Carregar mais'}));
 expect(await within(grid).findByRole('link',{name:`${label} 2`})).toBeInTheDocument();
});
