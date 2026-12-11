import path from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  // Ports live in server/.env (PORT = API, WEB_PORT = this dev server) so there is one place to change them.
  const serverEnv = loadEnv(mode, path.resolve(import.meta.dirname, "../server"), "");
  const apiTarget = serverEnv.API_URL || `http://127.0.0.1:${serverEnv.API_PORT || serverEnv.PORT || 43218}`;
  const webPort = Number(serverEnv.WEB_PORT) || 43217;
  // `vite build --mode app` makes the bundle for the Android app: no service worker, separate folder.
  const nativeApp = mode === "app";

  return {
    plugins: [
      react(),
      tailwindcss(),
      !nativeApp &&
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["favicon.svg", "apple-touch-icon.png"],
        manifest: {
          name: "StyleSync Lite — AI Wardrobe & Stylist",
          short_name: "StyleSync",
          description:
            "Your digital wardrobe with an AI stylist, virtual try-on model, grooming advisor, watches and perfumes.",
          theme_color: "#07070b",
          background_color: "#07070b",
          display: "standalone",
          orientation: "portrait",
          start_url: "/dashboard",
          scope: "/",
          categories: ["lifestyle", "shopping"],
          icons: [
            { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
          shortcuts: [
            { name: "Style me", url: "/stylist", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] },
            { name: "Add clothes", url: "/add", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] },
            { name: "Try-On", url: "/try-on", icons: [{ src: "/pwa-192.png", sizes: "192x192" }] },
          ],
        },
        workbox: {
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api/, /^\/uploads/],
          globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith("/uploads/"),
              handler: "CacheFirst",
              options: { cacheName: "wardrobe-images", expiration: { maxEntries: 300 } },
            },
            {
              urlPattern: ({ url }) => url.hostname === "images.unsplash.com",
              handler: "CacheFirst",
              options: { cacheName: "seed-images", expiration: { maxEntries: 120 } },
            },
          ],
        },
        devOptions: { enabled: false },
      }),
    ],
    build: { outDir: nativeApp ? "dist-app" : "dist" },
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
        "@shared": path.resolve(import.meta.dirname, "../shared"),
      },
    },
    server: {
      port: webPort,
      host: "0.0.0.0",
      strictPort: true,
      allowedHosts: true,
      fs: { allow: [path.resolve(import.meta.dirname, "..")] },
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/uploads": { target: apiTarget, changeOrigin: true },
        "^/(download|app)/": { target: apiTarget, changeOrigin: true },
      },
    },
    preview: { port: 43119, host: "0.0.0.0" },
  };
});
