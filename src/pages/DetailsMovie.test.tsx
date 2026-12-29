import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import DetailsPage from "./DetailsPage";

vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/ContentRow", () => ({ default: () => null }));
vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchDetails: async (id: number) => ({
    id, title: id === 10378 ? "Big Buck Bunny" : "Vingadores", imdb_id: id === 10378 ? "tt1254207" : "tt21357150",
    release_date: "2008-05-20", vote_average: 7,
    genres: [], credits: { crew: [], cast: [] }, poster_path: null, backdrop_path: null,
  }),
  fetchVideos: async () => [{ site: "YouTube", type: "Trailer", key: "preview", iso_639_1: "pt", iso_3166_1: "BR", name: "Trailer dublado" }],
  fetchCinemaAvailability: async () => false,
  fetchSimilar: async () => [],
  fetchCertification: async () => "14",
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const open = (id: number) => render(
  <MemoryRouter initialEntries={[`/details/movie/${id}`]}>
    <Routes><Route path="/details/:type/:id" element={<DetailsPage />} /></Routes>
  </MemoryRouter>,
);

it("points to official platforms when the title is not licensed for playback", async () => {
  open(1003596);
  const primary = await screen.findByRole("button", { name: "Onde assistir" });
  expect(primary.nextElementSibling).toBe(await screen.findByRole("button", { name: "Trailer" }));
  expect(screen.queryByRole("link", { name: "Assistir" })).not.toBeInTheDocument();
});

it("plays a Creative Commons title through the protected playback route", async () => {
  open(10378);
  expect(await screen.findByRole("link", { name: "Assistir" })).toHaveAttribute("href", "/demo/teste-mp4");
  expect(screen.queryByRole("button", { name: "Onde assistir" })).not.toBeInTheDocument();
});
