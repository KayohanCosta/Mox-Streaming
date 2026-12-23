export interface TrailerPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  isMuted(): boolean;
  mute(): void;
  unMute(): void;
  setVolume(value: number): void;
  getVolume(): number;
  destroy(): void;
}

interface YouTubeApi {
  Player: new (frame: HTMLIFrameElement, options: {
    events: {
      onReady(): void;
      onStateChange(): void;
      onError(): void;
    };
  }) => TrailerPlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let loading: Promise<YouTubeApi> | undefined;

// Only load the official API after the viewer requests a trailer.
export function loadYouTube() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (loading) return loading;
  loading = new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(fail, 12000);
    function fail() {
      window.clearTimeout(timeout);
      window.onYouTubeIframeAPIReady = previous;
      script.remove();
      loading = undefined;
      reject(new Error("YouTube indisponível"));
    }
    window.onYouTubeIframeAPIReady = () => {
      if (!window.YT?.Player) return fail();
      window.clearTimeout(timeout);
      window.onYouTubeIframeAPIReady = previous;
      resolve(window.YT);
      previous?.();
    };
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export function connectYouTube(frame: HTMLIFrameElement, update: (p: TrailerPlayer) => void, onError: () => void) {
  let closed = false;
  let player: TrailerPlayer | undefined;
  let timer: number | undefined;
  const timeout = window.setTimeout(fail, 18000);
  function stop() {
    closed = true;
    window.clearTimeout(timeout);
    window.clearInterval(timer);
  }
  function fail() {
    if (closed) return;
    stop();
    onError();
  }
  function sync() {
    if (!closed && player?.getPlayerState) update(player);
  }
  loadYouTube().then(api => {
    if (closed) return;
    player = new api.Player(frame, {
      events: {
        onReady() {
          if (closed) return;
          window.clearTimeout(timeout);
          sync();
          timer = window.setInterval(sync, 400);
        },
        onStateChange: sync,
        onError: fail,
      },
    });
  }).catch(fail);
  return () => {
    stop();
    player?.destroy();
  };
}
