import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useState } from "react";
import DeviceNavigation from "./DeviceNavigation";
import TvTextInput from "./TvTextInput";
import CatalogFilterBar from './CatalogFilterBar';
import SeasonPicker from './SeasonPicker';
import { readCatalogFilters } from '@/lib/catalog-browser';
import { isTVMode, remoteKey } from "@/lib/tv-navigation";

const tv = () => sessionStorage.setItem("mox.tv-mode","1");
const rect = (x:number,y:number) => ({ x,y,width:100,height:50,top:y,left:x,right:x+100,bottom:y+50,toJSON:()=>({}) });
beforeEach(() => {
  sessionStorage.removeItem("mox.tv-mode");
  vi.spyOn(window,"scrollTo").mockImplementation(()=>{});
  vi.spyOn(window,"scrollBy").mockImplementation(()=>{});
  vi.spyOn(HTMLElement.prototype,"getBoundingClientRect").mockImplementation(function(){return rect(100,200);});
});
afterEach(() => {
  cleanup();vi.restoreAllMocks();sessionStorage.removeItem("mox.tv-mode");
  document.documentElement.classList.remove("tv-mode");delete document.documentElement.dataset.input;
});
function Current() { const location=useLocation();return <span data-testid="current">{location.pathname}</span>; }
it("recognizes legacy Samsung and LG Back, arrows and Enter",()=>{
  expect(remoteKey(new KeyboardEvent("keydown",{key:"Unidentified",keyCode:10009}))).toBe("Back");
  expect(remoteKey(new KeyboardEvent("keydown",{key:"Unidentified",keyCode:461}))).toBe("Back");
  expect(remoteKey(new KeyboardEvent("keydown",{key:"Unidentified",keyCode:39}))).toBe("ArrowRight");
  expect(remoteKey(new KeyboardEvent("keydown",{key:"Return"}))).toBe("Enter");
});
it("keeps TV mode across routes and does not Back out of the app entry",async()=>{
  tv();expect(isTVMode()).toBe(true);
  render(<MemoryRouter><DeviceNavigation/><Current/><Routes><Route path="/" element={<Link to="/my-list">Minha lista</Link>}/><Route path="/my-list" element={<button>Ordenar</button>}/></Routes></MemoryRouter>);
  const link=screen.getByRole("link");link.focus();
  fireEvent.keyDown(link,{key:"Unidentified",keyCode:13});
  expect(screen.getByTestId("current")).toHaveTextContent("/my-list");
  expect(document.documentElement).toHaveClass("tv-mode");
  fireEvent.keyDown(document.body,{key:"Unidentified",keyCode:10009});
  expect(screen.getByTestId("current").textContent).toBe("/");
  fireEvent.keyDown(document.body,{key:"Unidentified",keyCode:461});
  expect(screen.getByTestId("current").textContent).toBe("/");
  await waitFor(()=>expect(screen.getByRole("link")).toHaveFocus());
});
it("opens TV keyboard with Enter, uses remote buttons, then restores input focus and commits",async()=>{
  tv();
  function Field(){const [value,setValue]=useState("");return <TvTextInput aria-label="Buscar" value={value} onValueChange={setValue}/>;}
  render(<MemoryRouter><DeviceNavigation/><Field/></MemoryRouter>);
  const input=screen.getByRole("textbox");input.focus();
  fireEvent.keyDown(input,{key:"Enter"});
  const dialog=screen.getByRole("dialog");
  const a=screen.getByRole("button",{name:"A"});
  const b=screen.getByRole("button",{name:"B"});
  vi.spyOn(a,"getBoundingClientRect").mockReturnValue(rect(100,100));
  vi.spyOn(b,"getBoundingClientRect").mockReturnValue(rect(250,100));
  expect(a).toHaveFocus();
  fireEvent.keyDown(a,{key:"Enter"});
  fireEvent.keyDown(a,{key:"ArrowRight"});expect(b).toHaveFocus();
  fireEvent.keyDown(b,{key:"Enter"});
  const done=screen.getByRole("button",{name:"Concluir"});done.focus();fireEvent.keyDown(done,{key:"Enter"});
  expect(dialog).not.toBeInTheDocument();expect(input).toHaveValue("ab");expect(input).toHaveFocus();
  fireEvent.keyDown(input,{key:"Enter"});expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.keyDown(document.activeElement!,{keyCode:461,key:"Unidentified"});expect(screen.queryByRole("dialog")).not.toBeInTheDocument();expect(input).toHaveFocus();
});

it('moves inside the catalog filter dialog, selects with Enter and restores the trigger on TV Back',async()=>{
  tv();
  function Filters(){const [filters,setFilters]=useState(readCatalogFilters(new URLSearchParams()));return <CatalogFilterBar filters={filters} onChange={setFilters} onClear={()=>{}}/>;}
  render(<MemoryRouter><DeviceNavigation/><Filters/></MemoryRouter>);
  const trigger=screen.getByRole('button',{name:'Tipo Todos os tipos'});
  trigger.focus();fireEvent.keyDown(trigger,{key:'Enter'});
  const all=screen.getByRole('button',{name:'Todos os tipos'}),movies=screen.getByRole('button',{name:'Filmes'});
  vi.spyOn(all,'getBoundingClientRect').mockReturnValue(rect(100,100));
  vi.spyOn(movies,'getBoundingClientRect').mockReturnValue(rect(100,160));
  await waitFor(()=>expect(all).toHaveFocus());
  fireEvent.keyDown(all,{key:'ArrowDown'});expect(movies).toHaveFocus();
  fireEvent.keyDown(movies,{key:'Enter'});
  const updated=await screen.findByRole('button',{name:'Tipo Filmes'});
  await waitFor(()=>expect(updated).toHaveFocus());
  fireEvent.keyDown(updated,{key:'Enter'});
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.keyDown(document.activeElement!,{keyCode:10009,key:'Unidentified'});
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(()=>expect(updated).toHaveFocus());
});

it('lets the season dropdown handle TV arrows, Enter and legacy Back without leaving the title', async () => {
  tv();
  function Picker() { const [selected,setSelected]=useState(1); return <SeasonPicker seasons={[1,2,3].map(n=>({id:n,season_number:n,name:`Temporada ${n}`,episode_count:10,poster_path:null}))} selected={selected} onChange={setSelected}/>; }
  render(<MemoryRouter><DeviceNavigation/><Picker/></MemoryRouter>);
  const trigger=screen.getByRole('combobox',{name:'Selecionar temporada: Temporada 1'});
  trigger.focus();fireEvent.keyDown(trigger,{key:'Unidentified',keyCode:13});
  const first=await screen.findByRole('option',{name:'Temporada 1'});
  await waitFor(()=>expect(first).toHaveFocus());
  fireEvent.keyDown(first,{key:'Unidentified',keyCode:40});
  const second=screen.getByRole('option',{name:'Temporada 2'});
  await waitFor(()=>expect(second).toHaveFocus());
  fireEvent.keyDown(second,{key:'Unidentified',keyCode:13});
  await waitFor(()=>expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  expect(trigger).toHaveAccessibleName('Selecionar temporada: Temporada 2');
  await waitFor(()=>expect(trigger).toHaveFocus());
  fireEvent.keyDown(trigger,{key:'Enter'});
  await screen.findByRole('listbox');
  fireEvent.keyDown(document.activeElement!,{key:'Unidentified',keyCode:10009});
  await waitFor(()=>expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  await waitFor(()=>expect(trigger).toHaveFocus());
});
