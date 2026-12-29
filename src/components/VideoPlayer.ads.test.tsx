import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VideoPlayer from "./VideoPlayer";

vi.mock("@/lib/ads", async importOriginal => {
  const real = await importOriginal<typeof import("@/lib/ads")>();
  const ad = { id: "t", eyebrow: "MOX", title: "Teste", body: "corpo", seconds: 1, hue: 268 };
  return { ...real, AD_MID_ROLL_SECONDS: 60, pickAds: (kind: "pre" | "mid") => Array.from({ length: kind === "pre" ? 1 : 2 }, () => ad) };
});

let play: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function mount() {
  const view = render(<VideoPlayer contentTitle="Filme" source="movie" getStreamUrl={async () => "/movie.mp4"} />);
  await waitFor(() => expect(view.container.querySelector("video")?.getAttribute("src")).toBe("/movie.mp4"));
  const video = view.container.querySelector("video")!;
  Object.defineProperty(video, "duration", { value: 3600, configurable: true });
  return video;
}

describe("player ad breaks", () => {
  it("plays straight away when the plan has no ads", async () => {
    localStorage.setItem("mox.plan.v1", "premium");
    const video = await mount(); fireEvent.loadedMetadata(video);
    expect(screen.queryByRole("group", { name: /Anúncio/ })).not.toBeInTheDocument();
    expect(play).toHaveBeenCalled();
  });

  it("shows a pre-roll before the content and resumes when it ends", async () => {
    localStorage.setItem("mox.plan.v1", "essencial");
    const video = await mount(); fireEvent.loadedMetadata(video);
    expect(screen.getByRole("group", { name: "Anúncio antes do conteúdo" })).toBeInTheDocument();
    expect(screen.getByText("Anúncio 1 de 1")).toBeInTheDocument();
    expect(play).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("group", { name: /Anúncio/ })).not.toBeInTheDocument(), { timeout: 3000 });
    expect(play).toHaveBeenCalled();
  });

  it("interrupts with a mid-roll after the interval and blocks play controls during the ad", async () => {
    localStorage.setItem("mox.plan.v1", "essencial");
    const video = await mount(); fireEvent.loadedMetadata(video);
    await waitFor(() => expect(screen.queryByRole("group", { name: /Anúncio/ })).not.toBeInTheDocument(), { timeout: 3000 });
    Object.defineProperty(video, "paused", { value: false, configurable: true });
    video.currentTime = 70; fireEvent.timeUpdate(video);
    expect(screen.getByRole("group", { name: "Intervalo de anúncios" })).toBeInTheDocument();
    expect(screen.getByText("Anúncio 1 de 2")).toBeInTheDocument();
    play.mockClear(); fireEvent.keyDown(document.body, { key: " " });
    expect(play).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("group", { name: /Anúncio|Intervalo/ })).not.toBeInTheDocument(), { timeout: 4000 });
    expect(play).toHaveBeenCalled();
  });

  it("never interrupts the trailer or live TV", async () => {
    localStorage.setItem("mox.plan.v1", "essencial");
    render(<VideoPlayer contentTitle="Canal" source="live" liveMode getStreamUrl={async () => "/live.mp4"} />);
    await waitFor(() => expect(document.querySelector("video")?.getAttribute("src")).toBe("/live.mp4"));
    fireEvent.loadedMetadata(document.querySelector("video")!);
    expect(screen.queryByRole("group", { name: /Anúncio/ })).not.toBeInTheDocument();
  });
});
