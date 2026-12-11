import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import { config } from "./config.js";
import { errorHandler, notFound } from "./lib/http.js";
import authRoutes from "./routes/auth.js";
import clothesRoutes from "./routes/clothes.js";
import outfitRoutes from "./routes/outfits.js";
import plannerRoutes from "./routes/planner.js";
import insightRoutes from "./routes/insights.js";
import tryonRoutes from "./routes/tryon.js";
import groomingRoutes from "./routes/grooming.js";
import shareRoutes from "./routes/share.js";
import metaRoutes, { apkPath } from "./routes/meta.js";
import { storedImage } from "./lib/images.js";

/**
 * The Android app (and any separately hosted web build) calls the API from another origin with a Bearer
 * token. Cookies are never allowed cross-origin, so a wildcard origin can't be used to ride a browser session.
 */
function cors(req, res, next) {
  const origin = req.headers.origin;
  if (origin && origin !== `${req.protocol}://${req.headers.host}`) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "X-Session-Token");
    res.setHeader("Access-Control-Max-Age", "600");
    if (req.method === "OPTIONS") return res.status(204).end();
  }
  next();
}

function appGooglePage(clientId) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in to the StyleSync app</title>
<script src="https://accounts.google.com/gsi/client" async defer></script>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#07070b;color:#f4f3f8;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
.c{max-width:340px;padding:28px;text-align:center}p{color:#a8a6b4;line-height:1.5}#btn{display:flex;justify-content:center;margin:20px 0}a{color:#7de3ff}</style></head>
<body><div class="c"><h2>StyleSync</h2><p>Continue with Google to sign in to the StyleSync app.</p><div id="btn"></div><p id="msg"></p></div>
<script>
const CLIENT = ${JSON.stringify(clientId || "")};
const msg = (text) => (document.getElementById("msg").textContent = text);
async function done(r) {
  msg("Signing you in…");
  const g = await fetch("/api/auth/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential: r.credential }) });
  const gj = await g.json().catch(() => ({}));
  if (!g.ok) return msg(gj.error || "Google sign-in failed — try again.");
  const h = await fetch("/api/auth/app-handoff", { method: "POST", headers: { Authorization: "Bearer " + g.headers.get("X-Session-Token") } });
  const hj = await h.json().catch(() => ({}));
  if (!h.ok) return msg(hj.error || "Sign-in failed — try again.");
  const link = "stylesync://auth?code=" + encodeURIComponent(hj.code);
  location.href = link;
  msg("Signed in. If the app didn't open, ");
  const a = document.createElement("a");
  a.href = link;
  a.textContent = "tap here to return to StyleSync";
  document.getElementById("msg").append(a, ".");
}
window.onload = () => {
  if (!CLIENT) return msg("Google sign-in isn't set up on this server yet (GOOGLE_CLIENT_ID is missing in server/.env).");
  if (!window.google) return msg("Couldn't load Google sign-in — check your connection.");
  google.accounts.id.initialize({ client_id: CLIENT, callback: done });
  google.accounts.id.renderButton(document.getElementById("btn"), { theme: "filled_black", size: "large", shape: "pill", text: "continue_with" });
};
</script></body></html>`;
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());
  app.use(cors);

  app.use("/uploads", express.static(config.uploadsDir, { maxAge: "30d", immutable: true, setHeaders: (res) => res.setHeader("Access-Control-Allow-Origin", "*") }));
  app.get("/uploads/:file", async (req, res, next) => {
    const image = await storedImage(req.params.file);
    if (!image) return next();
    res.set({ "Content-Type": image.mimeType, "Cache-Control": "public, max-age=2592000, immutable", "Access-Control-Allow-Origin": "*" });
    res.send(image.buffer);
  });

  app.use("/api", metaRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/clothes", clothesRoutes);
  app.use("/api/outfits", outfitRoutes);
  app.use("/api/planner", plannerRoutes);
  app.use("/api/insights", insightRoutes);
  app.use("/api/tryon", tryonRoutes);
  app.use("/api/grooming", groomingRoutes);
  app.use("/api/share", shareRoutes);
  app.use("/api", (_req, _res, next) => next(notFound("Unknown API route")));

  app.get("/download/android", (_req, res) => {
    const apk = apkPath();
    if (apk) return res.download(apk, "StyleSync.apk");
    if (config.androidApkUrl) return res.redirect(config.androidApkUrl);
    res
      .status(404)
      .type("text")
      .send("This server doesn't host the Android app. Install StyleSync-Android.apk from the main StyleSync project, then enter this site's address on its Connect screen.");
  });
  // Opened in the phone's browser by the Android app: Google sign-in, then back to the app with a one-time code.
  app.get("/app/google", (_req, res) => res.type("html").send(appGooglePage(config.googleClientId)));

  // In production the API also serves the built PWA.
  const indexHtml = path.join(config.clientDist, "index.html");
  if (fs.existsSync(indexHtml)) {
    app.use(
      express.static(config.clientDist, {
        index: false,
        maxAge: "1h",
        setHeaders: (res, file) => {
          // The service worker and manifest must revalidate, otherwise installed apps never update.
          if (/(sw\.js|workbox-.*\.js|manifest\.webmanifest)$/.test(file)) res.setHeader("Cache-Control", "no-cache");
        },
      }),
    );
    app.get(/^(?!\/(api|uploads)\/).*/, (_req, res) => res.sendFile(indexHtml));
  } else {
    app.get("/", (_req, res) =>
      res
        .type("html")
        .send(
          `<p style="font-family:system-ui;padding:2rem;line-height:1.6">This is the StyleSync API. Open the app at <a href="http://localhost:${config.webPort}">http://localhost:${config.webPort}</a> (started by <code>npm run dev</code>), or run <code>npm run build</code> then <code>npm start</code> to serve the whole app from this address.</p>`,
        ),
    );
  }

  app.use(errorHandler);
  return app;
}
