import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Déployé sous https://<utilisateur>.github.io/suivi-muscu/
export default defineConfig({
  base: "/suivi-muscu/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/apple-touch-icon.png", "favicon.svg"],
      manifest: {
        name: "Suivi Muscu",
        short_name: "Muscu",
        description: "Suivi de musculation personnel — Programme v5",
        lang: "fr",
        start_url: "/suivi-muscu/",
        scope: "/suivi-muscu/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#17131c",
        theme_color: "#17131c",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        navigateFallback: "/suivi-muscu/index.html",
        // Gestes 3D : hors du préchargement (6,5 Mo), demandés séance par séance puis gardés hors ligne.
        // Changer le nom du cache quand un fichier .glb est modifié, sinon l'ancien reste affiché.
        runtimeCaching: [
          {
            urlPattern: ({ url }: { url: URL }) => url.pathname.endsWith(".glb"),
            handler: "CacheFirst",
            options: { cacheName: "gestes-3d-1", cacheableResponse: { statuses: [200] } }
          }
        ]
      }
    })
  ],
  test: {
    environment: "node"
  }
} as never);
