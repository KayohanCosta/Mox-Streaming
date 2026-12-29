import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import HeroBanner, { HERO_SLIDE_DURATION, nextEpisodeLabel } from "./HeroBanner";
import { fetchTitleLogo, type MediaItem } from "@/lib/tmdb";

vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchTitleLogo: vi.fn(async (item: MediaItem) => item.id === 3 ? null : `/logo-${item.id}.png`),
  fetchCertification: vi.fn(async () => "12"),
  fetchDetails: vi.fn(async () => ({ next_episode_to_air: null })),
}));
vi.mock("./HeroPreview", () => ({ default: () => <div data-testid="hero-preview-marker" /> }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("renders only the active logo, advances at 18s, and never falls back to cover art", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("min-width") }));
  const items = [1, 2, 3].map(id => ({
    id, title: "Filme " + id, media_type: "movie", poster_path: "/cover", backdrop_path: "/art",
    vote_average: 8, overview: "", popularity: 0,
  }));
  const { container } = render(<MemoryRouter><HeroBanner items={items} /></MemoryRouter>);
  const logos = () => container.querySelectorAll(".hero-title-logo");
  expect(logos()).toHaveLength(0);
  fireEvent.load(container.querySelector(".hero-backdrop")!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(logos()).toHaveLength(1);
  expect(logos()[0]).toHaveAttribute("src", "/logo-1.png");
  await act(async () => { await vi.advanceTimersByTimeAsync(HERO_SLIDE_DURATION); });
  fireEvent.load(container.querySelector(".hero-backdrop")!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(logos()).toHaveLength(1);
  expect(logos()[0]).toHaveAttribute("src", "/logo-2.png");
  fireEvent.load(logos()[0]);
  expect(logos()[0]).toHaveClass("is-ready");
  await act(async () => { await vi.advanceTimersByTimeAsync(HERO_SLIDE_DURATION); });
  fireEvent.load(container.querySelector(".hero-backdrop")!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(fetchTitleLogo).toHaveBeenCalledWith(items[2]);
  expect(logos()).toHaveLength(0);
});

it("themes only Harry Potter and resumes the countdown from the paused time", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const items = ["Harry Potter", "As Novas Desventuras de Cliff Booth"].map((title, index) => ({
    id: index + 1, title, media_type: "movie", poster_path: "/cover", backdrop_path: "/art",
    vote_average: 8, overview: "", popularity: 0,
  }));
  const { container } = render(<MemoryRouter><HeroBanner items={items} /></MemoryRouter>);
  const hero = container.querySelector(".cinema-hero")!;
  expect(hero).toHaveClass("hero-harry-potter");
  expect(hero.querySelector("[data-testid=hero-preview-marker]")).not.toBeNull();
  expect(hero.querySelectorAll(".hero-dot-fill")).toHaveLength(1);
  act(() => { vi.advanceTimersByTime(3000); });
  fireEvent.mouseEnter(hero);
  expect(hero).toHaveClass("hero-paused");
  act(() => { vi.advanceTimersByTime(10000); });
  expect(hero).toHaveClass("hero-harry-potter");
  fireEvent.mouseLeave(hero);
  act(() => { vi.advanceTimersByTime(HERO_SLIDE_DURATION - 3001); });
  expect(hero).toHaveClass("hero-harry-potter");
  act(() => { vi.advanceTimersByTime(1); });
  expect(hero).not.toHaveClass("hero-harry-potter");
  expect(hero.querySelector("[data-testid=hero-preview-marker]")).toBeNull();
  expect(hero).toHaveClass("hero-long-title");
  expect(hero.querySelector("h1")).toHaveTextContent(items[1].title);
  expect(hero.querySelectorAll(".hero-dot-fill")).toHaveLength(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
});

it("uses upcoming episode dates in Brazilian Portuguese without inventing an airtime", () => {
  const now = new Date("2026-12-29T12:00:00Z");
  expect(nextEpisodeLabel({ air_date: "2027-01-03" }, now)).toMatch(/domingo.*3 de janeiro/);
  expect(nextEpisodeLabel({ air_date: "2026-12-01" }, now)).toBeNull();
  expect(nextEpisodeLabel(null, now)).toBeNull();
});
