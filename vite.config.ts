import { defineConfig, loadEnv, type ViteDevServer } from "vite";
import { createDiretoflixMiddleware } from "./server/diretoflix";
import { createRedeMuvi } from "./server/redemuvi";
import { createRedeMuviXtreamMiddleware } from "./server/redemuvi-xtream";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { moxPwa } from "./build/pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "REDEMUVI_");
  const addonEnv = loadEnv(mode, process.cwd(), "VITE_DIRETOFLIX_");
  const username = env.REDEMUVI_USERNAME;
  const password = env.REDEMUVI_PASSWORD;
  const redeMuviXtreamUsername = env.REDEMUVI_XTREAM_USERNAME;
  const redeMuviXtreamPassword = env.REDEMUVI_XTREAM_PASSWORD;
  return {
    define: {
      "import.meta.env.VITE_REDEMUVI_ACTIVE": JSON.stringify(Boolean(username && password)),
      "import.meta.env.VITE_REDEMUVI_XTREAM_ACTIVE": JSON.stringify(Boolean(redeMuviXtreamUsername && redeMuviXtreamPassword)),
    },
    server: {
      host: mode === "development" && process.env.VITE_ADDON_LOCAL_TEST === "1" ? "127.0.0.1" : "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
      proxy: {
        "/redecanais": {
          target: "http://127.0.0.1:8787",
          changeOrigin: true,
          timeout: 180000,
          proxyTimeout: 180000,
          rewrite: (path) => path.replace(/^\/redecanais/, ""),
        },
        "/addon-local": {
          target: "http://127.0.0.1:8791",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/addon-local/, ""),
        },
        "/iptv": {
          target: "http://dgon.me",
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path.replace(/^\/iptv/, "/get.php"),
        },
      },
    },
    plugins: [react(), moxPwa(), mode === "development" && componentTagger(), {
      name: "mox-redemuvi-local",
      configureServer(server: ViteDevServer) {
        server.middlewares.use("/api/diretoflix", createDiretoflixMiddleware(addonEnv.VITE_DIRETOFLIX_MANIFEST_URL));
        server.middlewares.use("/api/redemuvi-catalog", createRedeMuvi({ username, password }));
        server.middlewares.use("/api/redemuvi", createRedeMuviXtreamMiddleware({
          username: redeMuviXtreamUsername,
          password: redeMuviXtreamPassword,
        }));
      },
    }].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
