import "@testing-library/jest-dom";

// JSDOM does not implement the scrolling API used by the accessible Select.
if (typeof HTMLElement !== "undefined" && !HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {};
}

// Vitest exposes its JSDOM instance. Use the test browser's isolated storage
// instead of Node's experimental Web Storage globals (also on Node 26).
const testWindow = (globalThis as typeof globalThis & {
  jsdom?: { window: Pick<Window, "localStorage" | "sessionStorage"> };
}).jsdom?.window;
if (testWindow) {
  for (const key of ["localStorage", "sessionStorage"] as const) {
    Object.defineProperty(globalThis, key, {
      configurable: true, writable: true, value: testWindow[key],
    });
  }
}

if (typeof window !== "undefined") Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
