import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfileGate from './ProfileGate';

vi.mock('@/lib/tmdb', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/tmdb')>()), fetchTrending: vi.fn().mockResolvedValue([]), fetchCategory: vi.fn().mockResolvedValue({ results: [], total_pages: 1 }) }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(cleanup);
it('walks landing → sign-in → plans → profile chooser', async () => {
  render(<MemoryRouter><ProfileGate><h1>Catálogo MOX</h1></ProfileGate></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'MOX' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^Entrar/ })[0]);
  expect(await screen.findByRole('heading', { name: 'Entre' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByRole('heading', { name: 'Escolha seu plano' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('radio', { name: /Família/ }));
  fireEvent.click(screen.getByRole('tab', { name: /Anual parcelado/ }));
  expect(screen.getByRole('radio', { name: /Família/ })).toHaveTextContent('R$ 26,18');
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  expect(screen.getByText('Quem está assistindo?')).toBeInTheDocument();
});
