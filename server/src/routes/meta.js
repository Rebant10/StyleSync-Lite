import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { config } from "../config.js";
import { dbInfo } from "../db/index.js";
import { geminiEnabled, geminiImagesAvailable } from "../lib/gemini.js";
import { emailDelivery } from "../lib/mail.js";
import { DEMO_CITY_NAMES, getForecast, getWeather } from "../services/weather.js";

const router = Router();

export const APK_PATHS = [path.resolve(config.rootDir, "..", "StyleSync-Android.apk")];
export const apkPath = () => APK_PATHS.find((p) => fs.existsSync(p)) || null;

router.get("/status", (_req, res) => {
  res.json({
    ok: true,
    version: "2.0.0",
    edition: "lite",
    features: {
      database: dbInfo().kind,
      geminiStylist: geminiEnabled(),
      photoTryOn: !geminiEnabled() ? false : geminiImagesAvailable() ? true : "billing",
      imageModel: geminiEnabled() ? config.geminiImageModel : null,
      liveWeather: config.openWeatherKey ? "openweather" : "open-meteo",
      images: config.cloudinaryEnabled ? "cloudinary" : dbInfo().kind === "mongo" ? "mongodb" : "disk",
      vision: geminiEnabled() ? "gemini" : "off",
      emailCodes: config.emailVerification ? emailDelivery() : "off",
      googleSignIn: Boolean(config.googleClientId),
      androidApp: Boolean(apkPath() || config.androidApkUrl),
    },
  });
});

router.get("/weather", async (req, res) => {
  res.json(await getWeather(String(req.query.city || "")));
});

router.get("/forecast", async (req, res) => {
  const city = String(req.query.city || "");
  res.json({ city, days: await getForecast(city) });
});

router.get("/cities", (_req, res) => res.json(DEMO_CITY_NAMES));

export default router;
