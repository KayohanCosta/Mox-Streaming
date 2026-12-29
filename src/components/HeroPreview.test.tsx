import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HeroPreview from "./HeroPreview";
import { fetchVideos } from "@/lib/tmdb";
import { connectYouTube } from "@/lib/youtube";

vi.mock("@/lib/tmdb", () => ({
  fetchVideos: vi.fn(async () => [{ key: "abcdefghijk", official: true }]),
  selectTrailerKey: (videos: { key: string }[]) => videos[0]?.key,
  fetchOriginalTrailer: vi.fn(async () => null),
}));
vi.mock("@/lib/youtube", () => ({ connectYouTube: vi.fn() }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
const item = { id: 7, title: "Filme", poster_path: null, backdrop_path: "/art", overview: "", vote_average: 8, popularity: 10 };
const localPlayer = { playVideo: vi.fn(), pauseVideo: vi.fn(), seekTo: vi.fn(), getCurrentTime: vi.fn(), getDuration: vi.fn(), getPlayerState: () => 1, isMuted: () => true, mute: vi.fn(), unMute: vi.fn(), setVolume: vi.fn(), getVolume: vi.fn(), destroy: vi.fn() };

it("loads only the active official preview, starts muted and exposes real mute control", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const available = vi.fn();
  const disconnect = vi.fn();
  vi.mocked(connectYouTube).mockImplementation((_frame, update) => { update(localPlayer); return disconnect; });
  const { container, rerender, unmount } = render(<HeroPreview item={item} type="movie" muted onAvailable={available}/>);
  expect(container.querySelector("iframe")).toBeNull();
  await act(async () => { await vi.advanceTimersByTimeAsync(2200); });
  expect(fetchVideos).toHaveBeenCalledWith(7, "movie");
  expect(container.querySelector("iframe")?.src).toContain("youtube.com/embed/abcdefghijk");
  const params = new URL(container.querySelector("iframe")!.src).searchParams;
  expect(params.get("controls")).toBe("0");
  expect(params.get("fs")).toBe("0");
  expect(localPlayer.mute).toHaveBeenCalled();
  expect(localPlayer.playVideo).toHaveBeenCalled();
  expect(available).toHaveBeenCalledWith(true);
  rerender(<HeroPreview item={item} type="movie" muted={false} onAvailable={available}/>);
  expect(localPlayer.unMute).toHaveBeenCalled();
  unmount();
  expect(disconnect).toHaveBeenCalled();
});

it("does not fetch preview media for reduced-motion viewers", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const { container } = render(<HeroPreview item={item} type="movie" muted onAvailable={vi.fn()}/>);
  await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
  expect(fetchVideos).not.toHaveBeenCalled();
  expect(container.querySelector("iframe")).toBeNull();
});
