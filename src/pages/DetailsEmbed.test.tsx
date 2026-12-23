import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DetailsPage from "./DetailsPage";
import { fetchMovieSources, fetchSeriesSources } from "@/lib/redecanais";

vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/ContentRow", () => ({ default: () => null }));
vi.mock("@/lib/titleAvailability", () => ({ useTitleAvailability: () => "upcoming", useEpisodeAvailability: () => "upcoming" }));
vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchDetails: vi.fn(async (id: number, type: string) => ({
    id, title: type === "movie" ? "Avatar" : undefined, name: type === "tv" ? "Droids" : undefined,
    release_date: type === "movie" ? "2009-12-18" : undefined, first_air_date: type === "tv" ? "1985-01-01" : undefined,
    vote_average: 7, genres: [], credits: { crew: [], cast: [] }, poster_path: null, backdrop_path: null,
    seasons: type === "tv" ? [{season_number: 1, episode_count: 2}] : undefined,
  })),
  fetchSeasonEpisodes: vi.fn(async () => [{id: 1, episode_number: 1, name: "Episódio 1", overview: "", still_path: null}]),
  fetchVideos: vi.fn(async () => []), fetchOriginalTrailer: vi.fn(async () => null), fetchCinemaAvailability: vi.fn(async () => false), fetchSimilar: vi.fn(async () => []), fetchCertification: vi.fn(async () => "L"),
}));
vi.mock("@/lib/redecanais", () => ({
  fetchMovieSources: vi.fn(), fetchSeriesSources: vi.fn(), resolveMovieStream: vi.fn(), resolveEpisodeStream: vi.fn(),
  prepareMovieStream: vi.fn(), prepareEpisodeStream: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute("open"); } });
});
afterEach(cleanup);

it.each(["/details/movie/19995", "/details/tv/25"])("opens only the official embed preview from Assistir: %s", async path => {
  const {container} = render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button",{ name: /^Assistir$/ }));
  expect(screen.getByRole("dialog")).toHaveTextContent("O serviço pode bloquear a reprodução no localhost.");
  expect(screen.getByRole("dialog")).toHaveTextContent("Player externo com anúncios");
  const expected = path.includes("/tv/") ? "/series/25/1/1?color=B784FA" : "/movie/19995?color=B784FA";
  expect(container.querySelector("iframe")).toHaveAttribute("src", `https://embed.redemuvi.lat${expected}`);
  expect(container.querySelector("video")).toBeNull();
  expect(fetchMovieSources).not.toHaveBeenCalled();
  expect(fetchSeriesSources).not.toHaveBeenCalled();
  if (path.includes("/tv/")) expect(screen.getByRole("dialog")).toHaveTextContent("Temporada 1 · Episódio 1");
  fireEvent.click(screen.getByRole("button",{name: "Voltar"}));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
