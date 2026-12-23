import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import ViewportMotion from "./ViewportMotion";

afterEach(() => { cleanup(); document.getElementById("root")?.remove(); vi.unstubAllGlobals(); });

it("reveals a shelf only after entering the viewport, without hiding it or touching the hero", () => {
  let callback: IntersectionObserverCallback;
  const observe = vi.fn(), unobserve = vi.fn(), disconnect = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(fn: IntersectionObserverCallback) { callback = fn; }
    observe = observe; unobserve = unobserve; disconnect = disconnect;
  });
  const root = document.createElement("div"); root.id = "root"; document.body.appendChild(root);
  const { container } = render(<MemoryRouter><ViewportMotion/><main className="premium-home"><section className="cinema-hero"/><section className="catalog-section">Filmes</section></main></MemoryRouter>, {container:root});
  const shelf = container.querySelector(".catalog-section")!, hero = container.querySelector(".cinema-hero")!;
  expect(observe).toHaveBeenCalledWith(shelf);
  expect(observe).not.toHaveBeenCalledWith(hero);
  expect(shelf).not.toHaveClass("mox-motion-reveal");
  act(() => callback([{ target: shelf, isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
  expect(shelf).toHaveClass("mox-motion-reveal");
  expect(unobserve).toHaveBeenCalledWith(shelf);
});
