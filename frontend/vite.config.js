import { realpathSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxy = {
  "/api": {
    target: process.env.VITE_PROXY_TARGET || "http://127.0.0.1:8010",
    changeOrigin: true,
  },
};

export default defineConfig({
  // Match Vite's resolved module paths when a Windows junction points to another drive.
  root: realpathSync(new URL(".", import.meta.url)),
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: true,
    proxy,
  },
  preview: {
    port: 5173,
    allowedHosts: true,
    proxy,
  },
});
