import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import VideoPlayer from "./VideoPlayer";

const mocks = vi.hoisted(() => ({ loadSource: vi.fn(), attachMedia: vi.fn() }));
vi.mock("hls.js", () => {
  class MockHls {
    static isSupported() { return true; }
    static Events = {
      MEDIA_ATTACHED: "attached", ERROR: "error", MANIFEST_PARSED: "manifest",
      LEVEL_SWITCHED: "level", AUDIO_TRACKS_UPDATED: "tracks", AUDIO_TRACK_SWITCHED: "audio",
    };
    private listeners = new Map<string, () => void>();
    on(event: string, handler: () => void) { this.listeners.set(event, handler); }
    loadSource = mocks.loadSource;
    attachMedia(video: HTMLVideoElement) {
      mocks.attachMedia(video);
      this.listeners.get("attached")?.();
    }
    destroy() {}
  }
  return { default: MockHls };
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("HLS playback", () => {
  it("attaches hls.js and loads the playlist even when native HLS claims support", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("maybe");
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    const url = "/test/master.m3u8";
    const { container } = render(<VideoPlayer contentTitle="Teste HLS" source="test" preferFullHD getStreamUrl={async () => ({url, format: "hls"})}/>);
    await waitFor(() => expect(mocks.loadSource).toHaveBeenCalledWith(url));
    const video = container.querySelector("video");
    expect(mocks.attachMedia).toHaveBeenCalledWith(video);
    expect(video?.getAttribute("src")).not.toBe(url);
  });
});
