/** Ask the actual media element, not a browser name or a User-Agent. */
export function supportsNativeHls(video: Pick<HTMLMediaElement, "canPlayType">) {
  return ["application/vnd.apple.mpegurl", "application/x-mpegURL"].some(mime => {
    const support = video.canPlayType(mime);
    return support === "probably" || support === "maybe";
  });
}

/** MSE support from Hls.isSupported() takes precedence over an optimistic native MIME response. */
export function chooseHlsEngine(hlsSupported: boolean, video: Pick<HTMLMediaElement, "canPlayType">) {
  if (hlsSupported) return "hls.js";
  return supportsNativeHls(video) ? "native" : "unsupported";
}

export async function tryMediaPlay(video: Pick<HTMLMediaElement, "play">) {
  try {
    await video.play();
    return "playing";
  } catch (error) {
    const name = error instanceof Error || error instanceof DOMException ? error.name : "";
    if (name === "AbortError") return "interrupted";
    if (name === "NotAllowedError") return "blocked";
    if (name === "NotSupportedError") return "unsupported";
    return "failed";
  }
}
