// @vitest-environment node
import { expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createRedeMuvi } from "../../server/redemuvi";
import { isLocalOrigin, isRedeMuviDetailPreview, redeMuviUrl } from "./redemuvi";

const credentials = { username: "test-user", password: "test-password" };
const movies = [{ id: 12, tmdb_id: 77 }, { id: 13, tmdb_id: 77, is_legendado: 1 }];
const series = [{ id: 34, tmdb_id: 88 }];
const url = "https://cdn.example.org/media.mp4?token=example";
function fixture() {
  return vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path === "/api/catalog/tmdb-ids") return Response.json({ movies, series });
    if (path === "/api/catalog/series-episodes") return Response.json({
      tmdb_id: 88, seasons: { 2: [{ season_num: 2, episode_num: 3, episode_id: 456 }] },
    });
    expect(init.redirect).toBe("manual");
    return Response.redirect(url, 302);
  });
}
function query(api: ReturnType<typeof createRedeMuvi>, path: string, host = "localhost:5173") {
  const res = {
    statusCode: 0, data: null, location: "", setHeader: vi.fn(),
    end(body?: string) { if (body) this.data = JSON.parse(body); },
    writeHead(status: number, headers: { Location: string }) {
      this.statusCode = status; this.location = headers.Location;
    },
  };
  return api({ method: "GET", url: path, headers: { host } } as IncomingMessage, res as unknown as ServerResponse).then(() => res);
}

it("does not send requests without credentials or for another host", async () => {
  const request = fixture();
  const api = createRedeMuvi({}, request);
  expect((await query(api, "/status")).data).toEqual({ configured: false });
  expect((await query(api, "/v1/availability/movie/77")).statusCode).toBe(503);
  expect((await query(api, "/status", "example.org")).statusCode).toBe(403);
  expect(request).not.toHaveBeenCalled();
});

it("caches the catalog and resolves only the selected movie version on demand", async () => {
  const request = fixture(), api = createRedeMuvi(credentials, request);
  const [hit, miss] = await Promise.all([77, 78].map(id => query(api, "/v1/availability/movie/" + id)));
  expect(hit.data).toMatchObject({ status: "available" });
  expect(miss.data).toMatchObject({ status: "upcoming" });
  expect(request).toHaveBeenCalledTimes(1);
  const play = "/v1/tmdb/movie/77/stream?language=en";
  const result = await query(api, play);
  expect(result.statusCode).toBe(302);
  expect(result.location).toBe(url);
  expect(String(request.mock.calls[1][0])).toMatch(/\/movie\/.+\/13\.mp4$/);
  await query(api, play);
  expect(request).toHaveBeenCalledTimes(2);
});

it("uses the provider episode ID and rejects missing episodes", async () => {
  const request = fixture(), api = createRedeMuvi(credentials, request);
  const list = await query(api, "/v1/tmdb/tv/88/episodes");
  expect(list.data).toMatchObject({ episodes: [{ season: 2, episode: 3 }] });
  const play = "/v1/tmdb/tv/88/season/2/episode/";
  expect((await query(api, play + "7/stream")).statusCode).toBe(404);
  expect((await query(api, play + "3/stream")).location).toBe(url);
  expect(String(request.mock.calls[2][0])).toMatch(/\/series\/.+\/456\.mp4$/);
  expect(request).toHaveBeenCalledTimes(3);
});

it("rejects a redirect containing the provider credentials", async () => {
  const request = fixture();
  request.mockResolvedValueOnce(Response.json({ movies, series }))
    .mockResolvedValueOnce(Response.redirect("https://cdn.example.org/test-user/test-password/file", 302));
  const result = await query(createRedeMuvi(credentials, request), "/v1/tmdb/movie/77/stream");
  expect(result.statusCode).toBe(502);
  expect(JSON.stringify(result)).not.toContain(credentials.password);
});

it("distinguishes local previews from public movie and series embeds", () => {
  expect(isLocalOrigin("localhost")).toBe(true);
  expect(isLocalOrigin("127.0.0.1")).toBe(true);
  expect(isLocalOrigin("preview.example.org")).toBe(false);
  expect(redeMuviUrl({ id: 88, media_type: "tv" })).toContain("/series/88?");
  expect(redeMuviUrl({ id: 77, media_type: "movie" })).toContain("/movie/77?");
  expect(redeMuviUrl({ id: -1 })).toBeNull();
  expect(redeMuviUrl({ id: 25, media_type: "tv" }, false, { season: 2, episode: 3 })).toContain("/series/25/2/3?");
  expect(redeMuviUrl({ id: 25, media_type: "tv" }, false, { season: 0, episode: 3 })).toBeNull();
  expect(isRedeMuviDetailPreview("movie", 19995)).toBe(true);
  expect(isRedeMuviDetailPreview("tv", 25)).toBe(true);
  expect(isRedeMuviDetailPreview("tv", 84958)).toBe(false);
});

it("enables the temporary external player for valid movie and series IDs and restores the default when disabled", () => {
  vi.stubEnv("VITE_REDEMUVI_EMBED_MODE", "true");
  try {
    expect(isRedeMuviDetailPreview("movie", 1003596)).toBe(true);
    expect(isRedeMuviDetailPreview("tv", 456)).toBe(true);
    expect(isRedeMuviDetailPreview("person", 456)).toBe(false);
    expect(isRedeMuviDetailPreview("movie", -1)).toBe(false);
    vi.stubEnv("VITE_REDEMUVI_EMBED_MODE", "false");
    expect(isRedeMuviDetailPreview("tv", 456)).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});