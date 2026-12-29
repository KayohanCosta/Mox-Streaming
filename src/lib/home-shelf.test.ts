import { afterEach, expect, it, vi } from "vitest";
import { getHomeShelfCard, moveHomeShelfFocus, pageHomeShelf, revealHomeShelfCard } from "./home-shelf";

const rect = (left: number, width: number): DOMRect => ({
  x: left, y: 0, width, height: 150, left, right: left + width, top: 0, bottom: 150, toJSON: () => ({}),
});

function shelf() {
  document.body.innerHTML = `<div class="premium-home"><div data-home-shelf><article><a href="#first">First</a></article><article><a href="#second">Second</a></article><article><a href="#third">Third</a></article></div><a href="#outside">Outside</a></div>`;
  const track = document.querySelector<HTMLElement>("[data-home-shelf]")!;
  const links = Array.from(track.querySelectorAll("a"));
  Object.defineProperty(track, "clientWidth", { value: 300 });
  track.getBoundingClientRect = () => rect(20, 300);
  track.scrollBy = vi.fn();
  Array.from(track.children).forEach((child, index) => {
    child.getBoundingClientRect = () => rect(30 + index * 170, 150);
  });
  links.forEach(link => { link.scrollIntoView = vi.fn(); });
  return { track, links };
}

afterEach(() => { document.body.innerHTML = ""; });

it("moves within the shelf and reveals the entire next card and its focus outline", () => {
  const { track, links } = shelf();
  links[0].focus();
  expect(moveHomeShelfFocus(links[0], 1)).toBe(true);
  expect(links[1]).toHaveFocus();
  expect(track.scrollBy).toHaveBeenCalledWith({ left: 40, behavior: "auto" });
  expect(moveHomeShelfFocus(links[1], 1)).toBe(true);
  expect(links[2]).toHaveFocus();
  expect(moveHomeShelfFocus(links[2], 1)).toBe(true);
  expect(links[2]).toHaveFocus();
  expect(moveHomeShelfFocus(links[2], -1)).toBe(true);
  expect(links[1]).toHaveFocus();
});

it("reveals a clipped leading edge when reached from another row or Tab", () => {
  const { track, links } = shelf();
  links[0].parentElement!.getBoundingClientRect = () => rect(-50, 150);
  revealHomeShelfCard(links[0]);
  expect(track.scrollBy).toHaveBeenCalledWith({ left: -80, behavior: "auto" });
  expect(getHomeShelfCard(document.querySelector('[href="#outside"]'))).toBeNull();
});

it("pages by whole card pitches rather than fixed pixels", () => {
  const { track } = shelf();
  pageHomeShelf(track, 1);
  expect(track.scrollBy).toHaveBeenCalledWith({ left: 170, behavior: "smooth" });
});
