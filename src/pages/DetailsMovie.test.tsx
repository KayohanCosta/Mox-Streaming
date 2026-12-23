import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import DetailsPage from "./DetailsPage";

vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/ContentRow", () => ({ default: () => null }));
vi.mock("@/lib/titleAvailability", () => ({ useTitleAvailability: () => "upcoming" }));
vi.mock("@/lib/tmdb", async original => ({
  ...await original<typeof import("@/lib/tmdb")>(),
  fetchDetails: async () => ({
    id: 1003596, title: "Vingadores", release_date: "2026-12-18", vote_average: 7,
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

it("offers the platform lookup rather than an active Watch button when no movie source is listed", async () => {
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({languages:[{id:"pt",available:false},{id:"en",available:false}]})));
  render(<MemoryRouter initialEntries={["/details/movie/1003596"]}><Routes><Route path="/details/:type/:id" element={<DetailsPage/>}/></Routes></MemoryRouter>);
  await screen.findByText("Sem fonte de reprodução confirmada na MOX.");
  expect(screen.queryByRole("button",{name:"Assistir"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button",{name:"Onde assistir"}));
  expect(screen.getByRole("heading",{name:"Onde assistir"})).toHaveFocus();
});

it("opens the original player before Trailer, retries only RedeMuvi and loads the movie on authorization", async () => {
  localStorage.clear();
  const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  const movie = "/api/redemuvi/v1/tmdb/movie/1003596";
  const stream = movie + "/stream?language=pt";
  let authorized = false;
  const request = vi.fn(async (path: string, options?: RequestInit) => {
    if (path === movie) return Response.json({ languages: [{ id: "pt", available: true }] });
    if (path === stream && options?.redirect === "manual") {
      if (!authorized) return Response.json({ error: { code: "redemuvi_not_configured" } }, { status: 503 });
      return { type: "opaqueredirect", status: 0 };
    }
    throw new Error("Unexpected source");
  });
  vi.stubGlobal("fetch", request);
  const { container } = render(
    <MemoryRouter initialEntries={["/details/movie/1003596"]}>
      <Routes><Route path="/details/:type/:id" element={<DetailsPage />} /></Routes>
    </MemoryRouter>
  );
  const watch = await screen.findByRole("button", { name: "Assistir" });
  expect(watch.nextElementSibling).toBe(await screen.findByRole("button", { name: "Trailer" }));
  expect(request.mock.calls.some(([path]) => path === stream)).toBe(false);
  fireEvent.click(watch);
  expect(container.querySelector(".mox-player")).toBeInTheDocument();
  expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent("senha da API da RedeMuvi");
  expect(container.querySelector("iframe,video")).toBeNull();
  authorized = true;
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(container.querySelector(".mox-player video")).toHaveAttribute("src", stream));
  const video = container.querySelector("video")!;
  Object.defineProperty(video, "duration", { value: 7200 });
  fireEvent.loadedMetadata(video);
  expect(play).toHaveBeenCalledOnce();
  expect(request.mock.calls.every(([path]) => path === movie || path === stream)).toBe(true);
  expect(request.mock.calls.filter(([path]) => path === stream)).toHaveLength(2);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(container.querySelector(".mox-player")).toBeNull();
});
