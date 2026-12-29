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
  // Sem checkout configurado, mostra o aviso e permite seguir sem pagar.
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: 'not_configured' }) }));
  fireEvent.click(screen.getByRole('button', { name: /Continuar para o pagamento/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('ainda não está ativo');
  fireEvent.click(screen.getByRole('button', { name: /sem pagar/ }));
  expect(screen.getByText('Quem está assistindo?')).toBeInTheDocument();
  vi.unstubAllGlobals();
});

it('sends only plan id and billing to the checkout API and redirects to the returned link', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ url: 'https://checkout.infinitepay.io/x' }) });
  vi.stubGlobal('fetch', fetchMock);
  render(<MemoryRouter><ProfileGate><h1>Catálogo MOX</h1></ProfileGate></MemoryRouter>);
  fireEvent.click(screen.getAllByRole('button', { name: /^Entrar/ })[0]);
  fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  await screen.findByRole('heading', { name: 'Escolha seu plano' });
  fireEvent.click(screen.getByRole('radio', { name: /Família/ }));
  fireEvent.click(screen.getByRole('tab', { name: /Anual parcelado/ }));
  fireEvent.click(screen.getByRole('button', { name: /Continuar para o pagamento/ }));
  await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.infinitepay.io/x'));
  const call = fetchMock.mock.calls.find(c => c[0] === '/api/checkout');
  expect(JSON.parse(call![1].body)).toEqual({ planId: 'familia', billing: 'annual' });
  vi.unstubAllGlobals();
});
