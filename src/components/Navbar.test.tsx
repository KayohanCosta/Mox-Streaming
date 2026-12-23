import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Navbar from './Navbar';
import DeviceNavigation from './DeviceNavigation';

function RouteState() {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="route">{location.pathname}</output><button onClick={() => navigate(-1)}>Histórico voltar</button><button>Fora do menu</button></>;
}
function setup(path = '/') {
  render(<MemoryRouter initialEntries={[path]}><DeviceNavigation/><Navbar/><RouteState/></MemoryRouter>);
  return screen.getByRole('button', { name: 'Abrir menu' });
}
beforeEach(() => { vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); delete document.documentElement.dataset.input; });

it('locks the page and confines arrow and Tab focus until Escape closes the drawer', () => {
  const opener = setup();
  fireEvent.click(opener);
  const dialog = screen.getByRole('dialog', { name: 'Menu de navegação' });
  const links = within(dialog).getAllByRole('link');
  const close = within(dialog).getByRole('button', { name: 'Fechar menu' });
  expect(links).toHaveLength(9);
  expect(links[0]).toHaveAttribute('aria-current','page');
  expect(links[0]).toHaveFocus();
  expect(document.body.style.position).toBe('fixed');
  expect(document.documentElement.style.overflow).toBe('hidden');
  fireEvent.keyDown(links[0], { key: 'ArrowDown' });
  expect(links[1]).toHaveFocus();
  fireEvent.keyDown(links[1], { key: 'ArrowRight' });
  expect(links[2]).toHaveFocus();
  close.focus();
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(links[links.length - 1]).toHaveFocus();
  screen.getByRole('button', { name: 'Fora do menu' }).focus();
  expect(links[0]).toHaveFocus();
  fireEvent.keyDown(links[0], { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.position).not.toBe('fixed');
  expect(opener).toHaveFocus();
  expect(screen.getByTestId('route')).toHaveTextContent('/');
});

it('closes with remote Back, backdrop and native history without leaving the original page', () => {
  const opener = setup('/category/series');
  fireEvent.click(opener);
  fireEvent.keyDown(document.activeElement!, { key: 'BrowserBack' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByTestId('route')).toHaveTextContent('/category/series');
  fireEvent.click(opener);
  fireEvent.click(document.querySelector('.nav-drawer-backdrop')!);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(opener);
  fireEvent.click(screen.getByRole('button', { name: 'Histórico voltar' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByTestId('route')).toHaveTextContent('/category/series');
});

it('uses real routes and replaces only the drawer history entry when selecting an item', () => {
  const opener = setup();
  fireEvent.click(opener);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('link',{name:'Acervo'}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByTestId('route')).toHaveTextContent('/acervo');
  expect(within(screen.getByRole('navigation',{name:'Navegação principal'})).getByRole('link',{name:'Acervo'})).toHaveAttribute('aria-current','page');
  fireEvent.click(screen.getByRole('button', { name: 'Histórico voltar' }));
  expect(screen.getByTestId('route').textContent).toBe('/');
});

it('opens the search inside the header actions, closes on Escape or outside click, and submits the current query', () => {
  setup();
  const open = screen.getByRole('button', { name: 'Abrir busca' });
  expect(screen.queryByRole('search')).not.toBeInTheDocument();
  fireEvent.click(open.querySelector('svg')!);
  const search = screen.getByRole('search');
  const input = within(search).getByRole('textbox');
  expect(search.closest('.mox-header-actions')).toBeTruthy();
  expect(input).toHaveFocus();
  expect(document.querySelector('.search-results-panel')).not.toBeInTheDocument();
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByRole('search')).not.toBeInTheDocument();
  expect(open).toHaveFocus();
  fireEvent.click(open);
  fireEvent.click(screen.getByRole('button', {name:'Fora do menu'}));
  expect(screen.queryByRole('search')).not.toBeInTheDocument();
  fireEvent.click(open);
  fireEvent.change(screen.getByRole('textbox'), {target:{value:'Duna'}});
  fireEvent.submit(screen.getByRole('search'));
  expect(screen.getByTestId('route')).toHaveTextContent('/search');
  expect(screen.queryByRole('search')).not.toBeInTheDocument();
});
