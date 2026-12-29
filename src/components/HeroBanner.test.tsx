import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import HeroBanner from "./HeroBanner";
import { fetchTitleLogo, type MediaItem } from "@/lib/tmdb";

vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchTitleLogo: vi.fn(async (item: MediaItem) => item.id === 3 ? null : `/logo-${item.id}.png`),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("renders only the active logo, advances at 9s, and never falls back to cover art", async () => {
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
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  fireEvent.load(container.querySelector(".hero-backdrop")!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(logos()).toHaveLength(1);
  expect(logos()[0]).toHaveAttribute("src", "/logo-2.png");
  fireEvent.load(logos()[0]);
  expect(logos()[0]).toHaveClass("is-ready");
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  fireEvent.load(container.querySelector(".hero-backdrop")!);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(fetchTitleLogo).toHaveBeenCalledWith(items[2]);
  expect(logos()).toHaveLength(0);
});
