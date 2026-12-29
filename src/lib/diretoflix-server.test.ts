// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import { classifyAddonStreams, createDiretoflixMiddleware } from "../../server/diretoflix";

const manifest = "https://diretoflix-br.marcosgspires04.workers.dev/manifest.json";
const direct = { name: "Direct HLS", url: "https://media.example.test/clip.m3u8" };
const restricted = { name: "Restricted", url: "https://media.example.test/private.m3u8", behaviorHints: { proxyHeaders: { request: { Referer: "https://provider.example.test" } } } };

function call(handler: ReturnType<typeof createDiretoflixMiddleware>, url: string, method = "GET") {
  const result = { statusCode: 0, body: "" };
  const res = { setHeader: vi.fn(), end: (body: string) => { result.body = body; }, get statusCode() { return result.statusCode; }, set statusCode(value: number) { result.statusCode = value; } };
  return handler({ url, method } as IncomingMessage, res as unknown as ServerResponse).then(() => ({ ...result, json: JSON.parse(result.body) }));
}

describe("Local MOX addon protocol adapter", () => {
  it("keeps direct source metadata and never returns restricted URLs or header instructions", () => {
    const value = classifyAddonStreams({ streams: [direct, restricted, { name: "External", externalUrl: "https://example.test" }, { url: "http://example.test/video.mp4" }] });
    expect(value.streams).toHaveLength(1);
    expect(value.streams[0].url).toBe(direct.url);
    expect(value.blocked.map(s => s.reason)).toEqual(["headers_required", "external_only", "invalid_url"]);
    expect(JSON.stringify(value)).not.toContain("private.m3u8");
  });
  it("queries only the fixed provider with the real MOX client identity and caches metadata", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ streams: [direct, restricted] })));
    const handler = createDiretoflixMiddleware(manifest, request as unknown as typeof fetch);
    const result = await call(handler, "/stream/movie/tt1234567.json");
    expect(result.statusCode).toBe(200);
    expect(result.json.blocked).toHaveLength(1);
    await call(handler, "/stream/movie/tt1234567.json");
    expect(request).toHaveBeenCalledTimes(1);
    expect((await call(handler, "/stream/movie/tt1234567.json?refresh=1")).statusCode).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledWith(new URL("https://diretoflix-br.marcosgspires04.workers.dev/stream/movie/tt1234567.json"), expect.objectContaining({ redirect: "error", headers: expect.objectContaining({ "User-Agent": expect.stringContaining("MOX-Streaming") }) }));
  });
  it("rejects caller-supplied URLs, arbitrary paths, invalid episode IDs and methods", async () => {
    const request = vi.fn();
    const handler = createDiretoflixMiddleware(manifest, request as unknown as typeof fetch);
    for (const url of ["/https://example.test", "/stream/movie/tt123.json?url=https://example.test", "/stream/series/tt123:1:0.json", "/stream/movie/../../manifest.json"]) expect((await call(handler,url)).statusCode).toBe(400);
    expect((await call(handler,"/stream/movie/tt1234567.json","POST")).statusCode).toBe(405);
    expect(request).not.toHaveBeenCalled();
  });
  it("preserves provider access refusal without attempting a bypass", async () => {
    const request = vi.fn(async () => new Response(null, { status: 403 }));
    const handler = createDiretoflixMiddleware(manifest, request as unknown as typeof fetch);
    expect((await call(handler,"/stream/series/tt1234567:1:2.json")).statusCode).toBe(403);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
