import "dotenv/config";
import crypto from "node:crypto";
import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

// Node gives each address of a host only 250 ms and then abandons it. Where IPv6 doesn't work (Render, many Wi-Fi
// networks), a slow link to a far-away API such as Open-Meteo then fails with "fetch failed" although IPv4 is fine.
dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamilyAttemptTimeout(2500);

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA_DIR = path.resolve(ROOT, process.env.DATA_DIR || "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

function resolveJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  // Dev convenience: persist a generated secret so sessions survive restarts.
  const file = path.join(DATA_DIR, ".jwt-secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(file, secret, { mode: 0o600 });
  console.warn("[config] JWT_SECRET not set — generated a local one in data/.jwt-secret");
  return secret;
}

export const config = {
  port: Number(process.env.PORT) || 43218,
  webPort: Number(process.env.WEB_PORT) || 43217,
  rootDir: ROOT,
  dataDir: DATA_DIR,
  uploadsDir: path.resolve(ROOT, process.env.UPLOADS_DIR || "uploads"),
  clientDist: path.resolve(ROOT, "../client/dist"),
  jwtSecret: resolveJwtSecret(),
  mongoUri: process.env.MONGODB_URI || "",
  geminiKey: process.env.GEMINI_API_KEY || "",
  geminiTextModel: process.env.GEMINI_MODEL || "gemini-3.6-flash",
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-lite-image",
  openWeatherKey: process.env.OPENWEATHER_API_KEY || "",
  androidApkUrl: process.env.ANDROID_APK_URL || "",
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || "",
  },
};

config.dev = process.argv.includes("--dev") || process.env.NODE_ENV === "development";
config.smtp = {
  host: process.env.SMTP_HOST || "",
  port: Number(process.env.SMTP_PORT) || 587,
  user: process.env.SMTP_USER || "",
  pass: process.env.SMTP_PASS || "",
  from: process.env.MAIL_FROM || (process.env.SMTP_USER ? `StyleSync <${process.env.SMTP_USER}>` : "StyleSync <no-reply@stylesync.app>"),
};
config.brevo = {
  apiKey: process.env.BREVO_API_KEY || "",
  from: process.env.MAIL_FROM || "",
};
config.emailVerification = !/^(0|off|false|no)$/i.test(process.env.EMAIL_VERIFICATION || "");
config.otpTtlMs = 10 * 60 * 1000;
config.googleClientId = process.env.GOOGLE_CLIENT_ID || "";
config.cloudinaryEnabled = Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret);
fs.mkdirSync(config.uploadsDir, { recursive: true });
