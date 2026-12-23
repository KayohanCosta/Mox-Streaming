import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import TrailerDialog from "./TrailerDialog";

afterEach(() => {
  cleanup();
  delete window.YT;
});

it("opens directly in the movie player, paused, and sends commands to the YouTube source", async () => {
  const close = vi.fn();
  const play = vi.fn(), pause = vi.fn(), seek = vi.fn(), destroy = vi.fn();
  let state = 2;
  window.YT = {
    Player: class {
      constructor(_frame: HTMLIFrameElement, options: { events: { onReady(): void } }) {
        queueMicrotask(options.events.onReady);
      }
      playVideo = play;
      pauseVideo = pause;
      getPlayerState = () => state;
      getCurrentTime = () => 5;
      getDuration = () => 120;
      getVolume = () => 70;
      isMuted = () => false;
      setVolume = vi.fn();
      mute = vi.fn();
      unMute = vi.fn();
      seekTo = seek;
      destroy = destroy;
    },
  };
  const { container, unmount } = render(<TrailerDialog title="Uma história" videoKey="abc123" onClose={close} />);
  expect(screen.getByRole("dialog", { name: "Uma história" })).toBeVisible();
  expect(screen.queryByText("Ver no YouTube")).toBeNull();
  const frame = screen.getByTitle("Trailer de Uma história") as HTMLIFrameElement;
  expect(frame.closest(".mox-player")).toContainElement(container.querySelector(".premium-player-console"));
  const url = new URL(frame.src);
  expect(url.searchParams.get("autoplay")).toBe("0");
  expect(url.searchParams.get("controls")).toBe("0");
  expect(url.searchParams.get("origin")).toBe(window.location.origin);
  const button = screen.getByRole("button", { name: "Reproduzir" });
  await waitFor(() => expect(button).toHaveFocus());
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(play).toHaveBeenCalledOnce();
  state = 1;
  fireEvent.click(button);
  expect(pause).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Avançar 10s" }));
  expect(seek).toHaveBeenCalledWith(15, true);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(close).toHaveBeenCalledOnce();
  unmount();
  expect(destroy).toHaveBeenCalledOnce();
});

it("does not mount a video when there is no trailer", () => {
  const { container } = render(<TrailerDialog title="Filme" videoKey={null} onClose={vi.fn()} />);
  expect(screen.getByRole("status")).toHaveTextContent("Trailer indisponível");
  expect(container.querySelector("iframe")).toBeNull();
});
