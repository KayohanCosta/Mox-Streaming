import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRedeMuviXtreamClient,
  resolveUpstreamPath,
} from "../../server/redemuvi-xtream";

const lookup = new URLSearchParams({
  title: "Duna: Parte Dois",
  original_title: "Dune: Part Two",
  year: "2024",
});

describe("Xtream-backed redemuvi-xtream routes", () => {
  it("validates local routes and requires TMDB title/year for matching", () => {
    expect(resolveUpstreamPath("/movie/693134", lookup)).toBe("/movie/693134");
    expect(resolveUpstreamPath("/tv/1399/s1/e2", lookup)).toBe("/tv/1399/s1/e2");
    expect(resolveUpstreamPath("/movie/0", lookup)).toBeNull();
    expect(resolveUpstreamPath("/movie/693134", new URLSearchParams())).toBeNull();
  });

  it("matches VOD by title and year and returns a credential-free local stream URL", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([
      { stream_id: 1, name: "Duna: Parte Dois (2023)", container_extension: "mp4" },
      { stream_id: 2, name: "Dune: Part Two (2024)", container_extension: "mkv" },
      { stream_id: 3, name: "Dune: Part One (2021)", container_extension: "mp4" },
    ]));
    const client = createRedeMuviXtreamClient({
      username: "test-user",
      password: "test-password",
      fetchImpl: fetchMock,
    });

    const result = await client.requestJSON(`/movie/693134?${lookup}`);
    const data = result.data as { data: { tmdb_id: number }; streams: { url: string; format: string }[] };
    const url = new URL(String(fetchMock.mock.calls[0][0]));

    expect(url.origin).toBe("https://api.redemuviapi.lat");
    expect(url.pathname).toBe("/player_api.php");
    expect(url.searchParams.get("action")).toBe("get_vod_streams");
    expect(url.searchParams.get("username")).toBe("test-user");
    expect(url.searchParams.get("password")).toBe("test-password");
    expect(data.data.tmdb_id).toBe(693134);
    expect(data.streams).toEqual([{
      url: expect.stringContaining("/stream/movie/2?"),
      format: "mp4",
      name: "RedeMuvi",
      language: "pt",
      isEmbed: false,
    }]);
    expect(data.streams[0].url).not.toContain("test-password");
  });

  it("loads series episodes through Xtream series_info and creates local episode streams", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([
        { series_id: 42, name: "Duna: A Profecia (2024)" },
      ]))
      .mockResolvedValueOnce(Response.json({
        info: { name: "Duna: A Profecia" },
        episodes: {
          "1": [{ id: 501, episode_num: 2, container_extension: "mp4" }],
        },
      }));
    const client = createRedeMuviXtreamClient({
      username: "test-user",
      password: "test-password",
      fetchImpl: fetchMock,
    });
    const seriesLookup = new URLSearchParams({
      title: "Duna: A Profecia",
      original_title: "Dune: Prophecy",
      year: "2024",
    });

    const metadata = await client.requestJSON(`/tv/12345?${seriesLookup}`);
    const episode = await client.requestJSON(`/tv/12345/s1/e2?${seriesLookup}`);
    const meta = metadata.data as { data: { seasons: { season_number: number; episodes: { episode_number: number }[] }[] } };
    const episodeData = episode.data as { streams: { url: string }[] };

    expect(meta.data.seasons).toEqual([{
      season_number: 1,
      episodes: [{ episode_number: 2, lang: "pt" }],
    }]);
    expect(episodeData.streams[0].url).toContain("/stream/series/501?");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.get("series_id")).toBe("42");
  });

  it("proxies media requests with range headers without returning account credentials", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([
        { stream_id: 2, name: "Dune: Part Two (2024)", container_extension: "mp4" },
      ]))
      .mockResolvedValueOnce(new Response("media", {
        status: 206,
        headers: { "Content-Range": "bytes 0-4/5", "Accept-Ranges": "bytes" },
      }));
    const client = createRedeMuviXtreamClient({
      username: "test-user",
      password: "test-password",
      fetchImpl: fetchMock,
    });
    const streamLookup = new URLSearchParams({
      ext: "mp4",
      tmdb_id: "693134",
      title: "Dune: Part Two",
      original_title: "Dune: Part Two",
      year: "2024",
    });

    const response = await client.proxyStream(`/stream/movie/2?${streamLookup}`, "bytes=0-4");
    const upstream = new URL(String(fetchMock.mock.calls[1][0]));
    const headers = fetchMock.mock.calls[1][1]?.headers as Record<string, string>;

    expect(response.status).toBe(206);
    expect(upstream.pathname).toBe("/movie/test-user/test-password/2.mp4");
    expect(headers.Range).toBe("bytes=0-4");
  });

  it("does not proxy a stream ID outside the matched catalog", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json([
      { stream_id: 2, name: "Dune: Part Two (2024)", container_extension: "mp4" },
    ]));
    const client = createRedeMuviXtreamClient({
      username: "test-user",
      password: "test-password",
      fetchImpl: fetchMock,
    });

    await expect(client.proxyStream(`/stream/movie/999?${new URLSearchParams({
      ext: "mp4",
      tmdb_id: "693134",
      title: "Dune: Part Two",
      year: "2024",
    })}`)).rejects.toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects provider authentication failures", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      user_info: { auth: 0, status: "Disabled" },
    }));
    const client = createRedeMuviXtreamClient({
      username: "expired",
      password: "expired",
      fetchImpl: fetchMock,
    });

    await expect(client.requestJSON(`/movie/693134?${lookup}`))
      .rejects.toMatchObject({ status: 403, code: "access_denied" });
  });
});

describe("redemuvi-xtream quality priority", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("picks the best HLS stream ahead of MP4 candidates", async () => {
    const { resolveRedeMuviXtreamMovie } = await import("./redemuvi-xtream");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      streams: [
        { name: "seekee", format: "hls", language: "pt", url: "https://cdn.example/seekee-720" },
        { name: "newlive", format: "mp4", language: "pt", url: "https://cdn.example/newlive" },
        { name: "mgeb", format: "hls", language: "pt", url: "https://cdn.example/mgeb-1080" },
      ],
    })));

    const chosen = await resolveRedeMuviXtreamMovie(693134, "pt");
    expect(chosen.name).toBe("mgeb");
  });
});
