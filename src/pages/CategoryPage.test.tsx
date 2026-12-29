import { cleanup,fireEvent,render,screen,waitFor,within } from '@testing-library/react';
import { MemoryRouter,Route,Routes } from 'react-router-dom';
import { afterEach,expect,it,vi } from 'vitest';
import CategoryPage from './CategoryPage';
import { fetchCategory } from '@/lib/tmdb';
vi.mock('@/components/Navbar',()=>({default:()=>null}));
vi.mock('@/lib/tmdb',async original=>({...await original<typeof import('@/lib/tmdb')>(),fetchCategory:vi.fn(async()=>({results:[],total_pages:75}))}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it('keeps deep anime pages accessible and resets them when filtering by year',async()=>{
 render(<MemoryRouter initialEntries={['/category/anime?view=grid&from=21&page=21']}><Routes><Route path="/category/:category" element={<CategoryPage/>}/></Routes></MemoryRouter>);
 await waitFor(()=>expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('with_keywords='),21));
 fireEvent.click(screen.getByRole('button',{name:'Ano Todos os anos'}));
 fireEvent.click(within(await screen.findByRole('dialog',{name:'Ano'})).getByRole('button',{name:'2025'}));
 await waitFor(()=>expect(fetchCategory).toHaveBeenCalledWith(expect.stringContaining('first_air_date_year=2025'),1));
});

it('offers a retry after an error and shows an empty state only after a successful request', async()=>{
  let failed=false;
  vi.mocked(fetchCategory).mockImplementation(async endpoint=>{if(new URLSearchParams(endpoint.split('?')[1]).get('with_genres')==='16,35'&&!failed){failed=true;throw new Error('offline');}return {results:[],total_pages:1};});
  render(<MemoryRouter initialEntries={['/category/anime?genre=comedy']}><Routes><Route path="/category/:category" element={<CategoryPage/>}/></Routes></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
  expect(screen.queryByText('Nenhum título nesta seleção.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Tentar novamente'}));
  expect(await screen.findByText('Nenhum título nesta seleção.')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
