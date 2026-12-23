import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfileGate from './ProfileGate';

vi.mock('@/lib/tmdb', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/tmdb')>()), fetchTrending: vi.fn().mockResolvedValue([]) }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(cleanup);
it('shows the welcome landing first and then the profile chooser after Entrar', () => {
  render(<MemoryRouter><ProfileGate><h1>Catálogo MOX</h1></ProfileGate></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'MOX' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: /^Entrar/ })[0]);
  expect(screen.getByText('Quem está assistindo?')).toBeInTheDocument();
});
