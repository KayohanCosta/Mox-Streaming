import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import ProfileGate from './ProfileGate';
import {activeProfileId,getProfiles} from '@/lib/profiles';
function mount(){return render(<MemoryRouter><ProfileGate><h1>Catálogo MOX</h1></ProfileGate></MemoryRouter>);}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();sessionStorage.setItem('mox.welcome-seen','1');});afterEach(()=>{document.querySelector<HTMLButtonElement>('.mox-opening')?.click();cleanup();document.getElementById('root')?.remove();});
it('requires a profile selection before mounting the catalog',()=>{
 mount();expect(screen.queryByText('Catálogo MOX')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Assistir como Você'}));expect(screen.getByText('Catálogo MOX')).toBeInTheDocument();expect(activeProfileId()).toBe('default');
});
it('creates a named profile and selects it after saving',()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'Novo perfil'}));fireEvent.change(screen.getByLabelText('Nome do perfil'),{target:{value:'Costa'}});fireEvent.click(screen.getByRole('button',{name:'Azul'}));fireEvent.click(screen.getByRole('button',{name:'Salvar'}));expect(getProfiles()).toHaveLength(2);fireEvent.click(screen.getByRole('button',{name:'Assistir como Costa'}));expect(screen.getByText('Catálogo MOX')).toBeInTheDocument();expect(activeProfileId()).toBe(getProfiles()[1].id);
});
it('protects a profile with a 4-digit numeric PIN',async()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'Novo perfil'}));
 fireEvent.change(screen.getByLabelText('Nome do perfil'),{target:{value:'Costa'}});
 fireEvent.click(screen.getByRole('button',{name:/Bloqueio com PIN/}));
 fireEvent.change(screen.getByLabelText('PIN de 4 dígitos'),{target:{value:'12ab34567'}});
 expect(screen.getByLabelText('PIN de 4 dígitos')).toHaveValue('1234');
 fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
 await vi.waitFor(()=>expect(getProfiles()).toHaveLength(2));
 expect(getProfiles()[1].pin).toBeTruthy();expect(JSON.stringify(getProfiles()[1])).not.toContain('1234');
 fireEvent.click(screen.getByRole('button',{name:'Assistir como Costa'}));
 expect(screen.getByRole('heading',{name:'Digite o PIN'})).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('PIN de 4 dígitos'),{target:{value:'0000'}});
 expect(await screen.findByRole('alert')).toHaveTextContent('PIN incorreto');expect(activeProfileId()).toBeNull();
 fireEvent.change(screen.getByLabelText('PIN de 4 dígitos'),{target:{value:'1234'}});
 expect(await screen.findByText('Catálogo MOX')).toBeInTheDocument();expect(activeProfileId()).toBe(getProfiles()[1].id);
});
it('creates a Kids profile and shows its badge',async()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'Novo perfil'}));
 fireEvent.change(screen.getByLabelText('Nome do perfil'),{target:{value:'Bia'}});
 const kids=screen.getByRole('switch',{name:/Perfil Kids/});expect(kids).toHaveAttribute('aria-checked','false');fireEvent.click(kids);expect(kids).toHaveAttribute('aria-checked','true');
 fireEvent.click(screen.getByRole('button',{name:'Salvar'}));
 await vi.waitFor(()=>expect(getProfiles()[1]?.kids).toBe(true));
 expect(screen.getByText('Kids')).toBeInTheDocument();
});

it('plays the opening only on profile selection, and lets the viewer skip before using the catalog',()=>{
 const root=document.createElement('div');root.id='root';document.body.appendChild(root);
 render(<MemoryRouter><ProfileGate><h1>Catalog</h1></ProfileGate></MemoryRouter>,{container:root});
 expect(document.querySelector('.mox-opening')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Editar perfis'}));
 expect(document.querySelector('.mox-opening')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:/Concluir/}));
 fireEvent.click(screen.getByRole('button',{name:/Assistir como/}));
 const opening=screen.getByRole('button',{name:'Pular abertura da MOX'});
 expect(root).toHaveAttribute('inert');
 expect(activeProfileId()).toBe('default');
 fireEvent.click(opening);
 expect(root).not.toHaveAttribute('inert');
 expect(screen.queryByRole('button',{name:'Pular abertura da MOX'})).not.toBeInTheDocument();
 expect(screen.getByText('Catalog')).toBeInTheDocument();
});

it('returns to the catalog automatically when the opening cannot load',()=>{
 vi.useFakeTimers();
 try {
  const root=document.createElement('div');root.id='root';document.body.appendChild(root);
  render(<MemoryRouter><ProfileGate><h1>Catalog</h1></ProfileGate></MemoryRouter>,{container:root});
  fireEvent.click(screen.getByRole('button',{name:/Assistir como/}));
  expect(root).toHaveAttribute('inert');
  vi.advanceTimersByTime(1400);
  expect(root).not.toHaveAttribute('inert');
  expect(screen.getByText('Catalog')).toBeInTheDocument();
 } finally {vi.useRealTimers();}
});