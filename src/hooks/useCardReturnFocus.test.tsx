import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Link, Routes, Route, useNavigate } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import useCardReturnFocus from './useCardReturnFocus';

function Navigation() { useCardReturnFocus(); return null; }
function Details() { const navigate = useNavigate(); return <button onClick={() => navigate(-1)}>Voltar ao catálogo</button>; }
function Home() {
  return <div className="premium-home">{['Top 10','Filmes populares'].map(label => <section key={label} aria-label={label}><h2>{label}</h2><div className="media-card"><Link to="/details/movie/123">Mesmo filme</Link></div></section>)}</div>;
}

afterEach(() => vi.restoreAllMocks());
it('restores the exact originating shelf, even if a title appears more than once', async () => {
  vi.spyOn(window,'scrollTo').mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({ width: 180, height: 270, x: 0, y: 0, left: 0, top: 0, right: 180, bottom: 270, toJSON: () => ({}) });
  render(<MemoryRouter><Navigation/><Routes><Route path="/" element={<Home/>}/><Route path="/details/:type/:id" element={<Details/>}/></Routes></MemoryRouter>);
  const duplicate = () => within(screen.getByRole('region',{name:'Filmes populares'})).getByRole('link');
  fireEvent.click(duplicate());
  fireEvent.click(await screen.findByRole('button',{name:'Voltar ao catálogo'}));
  await waitFor(() => expect(duplicate()).toHaveFocus());
  expect(within(screen.getByRole('region',{name:'Top 10'})).getByRole('link')).not.toHaveFocus();
});
