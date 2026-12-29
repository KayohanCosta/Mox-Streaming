import type { IncomingMessage, ServerResponse } from "node:http";
import {
  createRedeMuviXtreamClient,
  pipeRedeMuviXtreamStream,
  resolveUpstreamPath,
} from "../server/redemuvi-xtream";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.statusCode = 405;
    res.end(JSON.stringify({ error: { code: "method_not_allowed" } }));
    return;
  }

  const rawUrl = new URL(req.url || "/", "http://localhost");
  const routePath = rawUrl.pathname.replace(/^\/api\/redemuvi/, "") || "/";
  const client = createRedeMuviXtreamClient({
    username: process.env.REDEMUVI_XTREAM_USERNAME,
    password: process.env.REDEMUVI_XTREAM_PASSWORD,
  });

  try {
    if (routePath === "/status") {
      res.statusCode = 200;
      res.end(JSON.stringify({ configured: client.configured }));
      return;
    }
    if (routePath.startsWith("/stream/")) {
      const response = await client.proxyStream(`${routePath}?${rawUrl.searchParams}`, req.headers.range);
      await pipeRedeMuviXtreamStream(response, res);
      return;
    }
    if (!resolveUpstreamPath(routePath, rawUrl.searchParams)) {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: { code: "invalid_request" } }));
      return;
    }

    const result = await client.requestJSON(`${routePath}?${rawUrl.searchParams}`);
    res.statusCode = result.status;
    res.end(JSON.stringify(result.data));
  } catch (error) {
    const providerError = error as { status?: number; code?: string; message?: string };
    res.statusCode = providerError.status && providerError.status >= 400 && providerError.status < 600
      ? providerError.status
      : 502;
    res.end(JSON.stringify({
      error: {
        code: providerError.code || "upstream_unavailable",
        message: providerError.message || "Não foi possível carregar o conteúdo.",
      },
    }));
  }
}
