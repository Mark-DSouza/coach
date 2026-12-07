/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Paths the Worker answers itself (wrangler.jsonc run_worker_first). The service worker must
// let navigations to them reach the network instead of serving the cached app shell.
const WORKER_PATHS = [
  /^\/api\//,
  /^\/mcp/,
  /^\/login/,
  /^\/authorize/,
  /^\/callback/,
  /^\/token/,
  /^\/register/,
  /^\/\.well-known\//,
];

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Coach",
        short_name: "Coach",
        description: "The Athlete's training Dashboard.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#171717",
        background_color: "#ffffff",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Only the built app is cached; /api is live Garmin data and is never cached.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: WORKER_PATHS,
      },
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
  },
});
