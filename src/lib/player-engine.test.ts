import { describe, expect, it, vi } from "vitest";
import { chooseHlsEngine, supportsNativeHls, tryMediaPlay } from "./player-engine";

describe("Browser-native HLS", () => {
  it("uses the native engine only when the media element advertises HLS support", () => {
    const canPlayType = vi.fn(() => "probably" as CanPlayTypeResult);
    expect(supportsNativeHls({canPlayType})).toBe(true);
    expect(canPlayType).toHaveBeenCalledWith("application/vnd.apple.mpegurl");
  });
  it("recognizes the alternate HLS MIME type", () => {
    expect(supportsNativeHls({canPlayType: mime=>mime==="application/x-mpegURL"?"maybe":""})).toBe(true);
  });
  it("leaves unsupported HLS to the existing hls.js path", () => {
    expect(supportsNativeHls({canPlayType: ()=>""})).toBe(false);
  });
});

describe("HLS engine selection", () => {
  it("prefers hls.js over a misleading native MIME response", () => {
    expect(chooseHlsEngine(true, {canPlayType: () => "maybe"})).toBe("hls.js");
  });
  it("only falls back to native when hls.js is not supported", () => {
    expect(chooseHlsEngine(false, {canPlayType: () => "probably"})).toBe("native");
    expect(chooseHlsEngine(false, {canPlayType: () => ""})).toBe("unsupported");
  });
});

describe("play promise", () => {
  it.each([
    ["AbortError", "interrupted"],
    ["NotAllowedError", "blocked"],
    ["NotSupportedError", "unsupported"],
    ["NetworkError", "failed"],
  ])("classifies %s without rejecting", async (name, expected) => {
    expect(await tryMediaPlay({play: vi.fn().mockRejectedValue(new DOMException("test", name))})).toBe(expected);
  });
  it("handles successful playback", async () => {
    expect(await tryMediaPlay({play: vi.fn().mockResolvedValue(undefined)})).toBe("playing");
  });
});
