import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import MediaCard from './MediaCard';

vi.mock('@/lib/titleAvailability', () => ({ useTitleAvailability: () => 'upcoming' }));
vi.mock('@/lib/redecanais', () => ({ prepareMovieStream: vi.fn() }));
vi.mock('@/lib/redemuvi', () => ({ redeMuviMovieAPI: false }));
vi.mock('./SaveTitleButton', () => ({ default: () => null }));

it('keeps synopsis out of the preview and opens details on a single click', () => {
  const item = {id:123,title:'Título real',release_date:'2024-01-01',media_type:'movie',poster_path:'/poster.jpg',backdrop_path:null,overview:'Sinopse do catálogo.',vote_average:8,popularity:1};
  const { container } = render(<MemoryRouter><Routes><Route path="/" element={<MediaCard item={item} type="movie"/>}/><Route path="/details/movie/123" element={<h1>Detalhes abertos</h1>}/></Routes></MemoryRouter>);
  expect(container.querySelector('.media-card-art .media-card-preview')).not.toHaveTextContent(item.overview);
  expect(container.querySelector('.media-card > a > h3')).toBeNull();
  expect(container.querySelector('.card-rating')).toBeNull();
  fireEvent.click(screen.getByRole('link',{name:item.title}));
  expect(screen.getByRole('heading',{name:'Detalhes abertos'})).toBeInTheDocument();
});

it('shows a known number of seasons without inventing counts',()=>{
  const item={id:9,name:'Série real',first_air_date:'2024-01-01',media_type:'tv',poster_path:'/poster.jpg',backdrop_path:null,overview:'',vote_average:8,popularity:1,number_of_seasons:3};
  render(<MemoryRouter><MediaCard item={item} type="tv" showSeasons/></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Série real, 3 temporadas'})).toBeInTheDocument();
});

it('keeps the ranking separate from the artwork and exposes the rank to screen readers',()=>{
  const item={id:12,title:'Filme real',release_date:'2024-01-01',media_type:'movie',poster_path:'/poster.jpg',backdrop_path:null,overview:'',vote_average:8,popularity:1};
  const {container}=render(<MemoryRouter><MediaCard item={item} type="movie" rank={1}/></MemoryRouter>);
  expect(container.querySelector('.ranked-card > a > .rank-badge')).toHaveTextContent('1');
  expect(container.querySelector('.media-card-art .rank-badge')).toBeNull();
  expect(screen.getByRole('link',{name:'1º lugar: Filme real, avaliação 80%'})).toHaveAttribute('href','/details/movie/12');
  expect(container.querySelector('.ranked-card > a > h3')).toBeNull();
  expect(container.querySelector('.ranked-card .card-rating')).toBeNull();
  expect(container.querySelector('.ranked-card > a > p')).toBeNull();
  expect(container.querySelector('.title-preview')).toHaveTextContent(item.title);
  expect(container.querySelector('.title-preview-score')).toHaveTextContent('80%');
});

it('keeps a recognizable poster fallback if the actual artwork fails',()=>{
  const item={id:12,title:'Filme real',media_type:'movie',poster_path:'/broken.jpg',backdrop_path:null,overview:'',vote_average:8,popularity:1};
  const {container}=render(<MemoryRouter><MediaCard item={item} type="movie"/></MemoryRouter>);
  fireEvent.error(screen.getByRole('img',{name:'Filme real'}));
  expect(container.querySelector('.media-card-art-fallback')).toHaveTextContent('Filme real');
  expect(screen.getByRole('link',{name:'Filme real'})).toHaveAttribute('href','/details/movie/12');
});
