import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "assets/logo-black.png",
        "assets/tono-photo-logo.jpg",
        "assets/banner-citibanamex-3msi.png",
      ],
      manifest: {
        name: "Toño Persianas — Cotizador e Inventario",
        short_name: "Toño Persianas",
        description: "Cotizador de persianas y gestión de inventario móvil para Toño Persianas",
        lang: "es",
        theme_color: "#1c1917",
        background_color: "#fafaf9",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "assets/logo-black.png",
            sizes: "256x256",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,jpg,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /\/api\/v1\/catalog\/sync-bundle$/,
            handler: "NetworkFirst",
            options: {
              cacheName: "tono-catalog-cache",
              expiration: { maxEntries: 5, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
