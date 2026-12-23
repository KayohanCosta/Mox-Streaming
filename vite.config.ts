import { defineConfig, loadEnv, type ViteDevServer } from "vite";
import { createRedeMuvi } from "./server/redemuvi";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { moxPwa } from "./build/pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = command === "serve" ? loadEnv(mode, process.cwd(), "REDEMUVI_") : {};
  const username = env.REDEMUVI_USERNAME;
  const password = env.REDEMUVI_PASSWORD;
  return {
    define: {
      "import.meta.env.VITE_REDEMUVI_ACTIVE": JSON.stringify(Boolean(username && password)),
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
        server.middlewares.use("/api/redemuvi", createRedeMuvi({ username, password }));
      },
    }].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
