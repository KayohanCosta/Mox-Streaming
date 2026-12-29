import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DemoPlayPage from "./DemoPlayPage";
import { getDemoProgress } from "@/lib/demo-progress";

vi.mock("@/lib/account", async original => ({ ...await original<typeof import("@/lib/account")>(), accountsEnabled: true }));
vi.mock("@/lib/ads", async original => ({ ...await original<typeof import("@/lib/ads")>(), adsEnabled: () => false }));
vi.mock("@/lib/playback", async original => ({
  ...await original<typeof import("@/lib/playback")>(),
  requestPlay: vi.fn(async (id: string) => ({ url: `/${id}.mp4`, expiresIn: 1200, ads: false, attribution: "Blender Foundation", rating: "L" })),
  sendBeat: vi.fn(async () => ({ ok: true })), stopPlayback: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchDetails: vi.fn(async () => ({ id: 10, name: "Série", seasons: [{ season_number: 1, episode_count: 2 }, { season_number: 2, episode_count: 1 }] })),
  fetchSeasonEpisodes: vi.fn(async (_id: number, season: number) => (season === 1 ? [1, 2] : [1]).map(n => ({ id: season * 10 + n, episode_number: n, name: `Capítulo ${season}.${n}`, overview: "", still_path: null, vote_average: 8, air_date: "2021-01-01" }))),
}));

const Where = () => { const { pathname, search } = useLocation(); return <output data-testid="url">{pathname + search}</output>; };
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><Where /><Routes><Route path="/demo/:titleId" element={<DemoPlayPage />} /></Routes></MemoryRouter>);
const url = () => screen.getByTestId("url").textContent!;
async function ready(container: HTMLElement) {
  await waitFor(() => expect(container.querySelector("video")?.getAttribute("src")).toBeTruthy());
  const video = container.querySelector("video")!;
  Object.defineProperty(video, "duration", { value: 100, configurable: true });
  fireEvent.loadedMetadata(video); fireEvent.playing(video);
  return video;
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("advances through episodes and seasons and stops after the last one", async () => {
  const { container } = open("/demo/teste-mp4?serie=10&t=1&e=2");
  fireEvent.click(await screen.findByRole("button", { name: "Próximo episódio" }));
  await waitFor(() => expect(url()).toContain("t=2&e=1"));
  await ready(container);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Próximo episódio" })).not.toBeInTheDocument());
});

it("moves to the next episode when the video ends, keeping progress per episode", async () => {
  const { container } = open("/demo/teste-mp4?serie=10&t=1&e=1");
  await screen.findByRole("button", { name: "Próximo episódio" });
  const video = await ready(container);
  video.currentTime = 100; fireEvent.ended(video);
  await waitFor(() => expect(url()).toContain("t=1&e=2"));
  expect(getDemoProgress("tv-10-1-1")?.completed).toBe(true);
});

it("offers the next episode near the end and lets the viewer stay in the credits", async () => {
  const { container } = open("/demo/teste-mp4?serie=10&t=1&e=1");
  await screen.findByRole("button", { name: "Próximo episódio" });
  const video = await ready(container);
  video.currentTime = 90; fireEvent.timeUpdate(video);
  const card = await screen.findByRole("region", { name: "Próximo episódio" });
  expect(card).toHaveTextContent("Próximo episódio em 10 s");
  fireEvent.click(within(card).getByRole("button", { name: "Ver créditos" }));
  expect(screen.queryByRole("region", { name: "Próximo episódio" })).not.toBeInTheDocument();
  video.currentTime = 100; fireEvent.ended(video);
  expect(url()).toContain("t=1&e=1");
});

it("lists episodes by season and plays the chosen one", async () => {
  open("/demo/teste-mp4?serie=10&t=1&e=1");
  fireEvent.click(await screen.findByRole("button", { name: "Episódios" }));
  const list = screen.getByRole("dialog", { name: "Lista de episódios" });
  expect(await within(list).findByRole("button", { name: "Episódio 1: Capítulo 1.1, reproduzindo" })).toHaveAttribute("aria-current", "true");
  expect(within(list).getByRole("button", { name: "Assistindo agora" })).toBeDisabled();
  fireEvent.click(within(list).getByRole("button", { name: "Escolher temporada" }));
  expect(within(list).getByRole("button", { name: /Temporada 1/ })).toHaveAttribute("aria-current", "true");
  fireEvent.click(within(list).getByRole("button", { name: /Temporada 2/ }));
  expect(await within(list).findByRole("button", { name: "Episódio 1: Capítulo 2.1" })).toHaveAttribute("aria-expanded", "true");
  expect(url()).toContain("t=1&e=1");
  fireEvent.click(within(list).getByRole("button", { name: "Assistir episódio 1" }));
  await waitFor(() => expect(url()).toContain("t=2&e=1"));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("always shows quality and audio, and no episode controls on a movie", async () => {
  const { container } = open("/demo/teste-mp4");
  const video = await ready(container);
  Object.defineProperty(video, "videoHeight", { value: 360, configurable: true }); fireEvent(video, new Event("resize"));
  fireEvent.click(screen.getByRole("button", { name: "Qualidade do vídeo" }));
  expect(screen.getByRole("menuitemradio", { name: /360p/ })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("button", { name: "Faixa de áudio" }));
  expect(screen.getByRole("menuitemradio", { name: /Original/ })).toHaveAttribute("aria-checked", "true");
  expect(screen.queryByRole("button", { name: "Episódios" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Próximo episódio" })).not.toBeInTheDocument();
});
