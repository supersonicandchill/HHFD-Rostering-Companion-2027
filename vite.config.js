import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// base "./" = works from ANY GitHub Pages repo name (or a folder) without edits.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["logo.png", "icon-180.png"],
      manifest: {
        name: "HHFD Daily Staffing", short_name: "HHFD Staffing", description: "Daily staffing board for Huber Heights Division of Fire",
        start_url: "./", scope: "./", display: "standalone", orientation: "any",
        background_color: "#F5F4EF", theme_color: "#2B3A52",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // The app shell is precached (small, so the first install is fast on station Wi-Fi or cellular).
      // The two big, rarely used files (the spreadsheet reader and the help PDFs) are cached the first time
      // they are used instead, then work offline. rangeRequests lets iOS Safari open a cached PDF.
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,svg,ico,webmanifest}"],
        globIgnores: ["**/exceljs*.js"],
        maximumFileSizeToCacheInBytes: 2_000_000,
        navigateFallback: "index.html",
        runtimeCaching: [{
          urlPattern: ({ url }) => /\.pdf$/i.test(url.pathname) || /\/assets\/exceljs[^/]*\.js$/.test(url.pathname),
          handler: "CacheFirst",
          options: { cacheName: "hhfd-heavy-files", rangeRequests: true, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 8 } },
        }],
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1500 },
});
