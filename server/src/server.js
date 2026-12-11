import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { initDb } from "./db/index.js";
import { createApp } from "./app.js";
import { refreshDefaultSeasons } from "./services/wardrobe.js";

await initDb();
await refreshDefaultSeasons().catch((e) => console.warn("[wardrobe] season check skipped:", e.message));
const app = createApp();
app.listen(config.port, "0.0.0.0", () => {
  const devMode = process.argv.includes("--dev");
  const built = fs.existsSync(path.join(config.clientDist, "index.html"));
  if (devMode) console.log(`[stylesync-lite] API ready on port ${config.port} — open the app at http://localhost:${config.webPort}`);
  else if (built) console.log(`[stylesync-lite] StyleSync Lite is running — open http://localhost:${config.port}`);
  else console.log(`[stylesync-lite] API ready on port ${config.port} — no built app yet: run "npm run build" first, or use "npm run dev"`);
});
