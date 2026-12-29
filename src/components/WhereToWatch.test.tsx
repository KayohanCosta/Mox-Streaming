import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import WhereToWatch from './WhereToWatch';
import type {MediaDetails} from '@/lib/tmdb';
const details: MediaDetails = {id:1,title:'Filme de teste',poster_path:null,backdrop_path:null,overview:'',genres:[],vote_average:0,popularity:0,credits:{cast:[],crew:[]}};
afterEach(cleanup);
it('always displays Where to watch without fabricating providers',()=>{
 render(<WhereToWatch details={details} inCinema={false}/>);
 expect(screen.getByRole('heading',{name:'Onde assistir'})).toBeInTheDocument();
 expect(screen.getByText(/Ainda não há plataformas confirmadas/)).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Ver todas as opções no JustWatch'})).toHaveAttribute('href','https://www.justwatch.com/br/busca?q=Filme%20de%20teste');
 expect(screen.queryByText('Em cartaz nos cinemas')).not.toBeInTheDocument();
});
it('shows cinema status, session lookup and real streaming providers separately',()=>{
 render(<WhereToWatch details={{...details,'watch/providers':{results:{BR:{ free:[{provider_id:7,provider_name:'Serviço real',logo_path:'/logo.jpg'}] }}}}} inCinema/>);
 expect(screen.getByText('Em cartaz nos cinemas')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Ver sessões'})).toHaveAttribute('href','https://www.ingresso.com/filmes');
 expect(screen.getByText('Serviço real')).toBeInTheDocument();
 expect(screen.getByText('Grátis')).toBeInTheDocument();
 expect(screen.queryByText(/Disponibilidade digital informada/)).not.toBeInTheDocument();
});
