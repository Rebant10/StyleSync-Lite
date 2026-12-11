import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../lib/auth.js";
import { geminiEnabled, geminiJson } from "../lib/gemini.js";
import { badRequest, HttpError } from "../lib/http.js";
import { BEARD_STYLES, FACE_SHAPE_IDS, HAIR_STYLES, recommendGrooming } from "../../../shared/grooming.js";

const router = Router();
router.use(requireAuth);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

router.get("/recommendations", (req, res) => {
  const g = req.user.grooming || {};
  const out = recommendGrooming({
    faceShape: String(req.query.faceShape || g.faceShape || "oval"),
    gender: req.user.gender,
    hairType: String(req.query.hairType || g.hairType || "straight"),
    beardGrowth: String(req.query.beardGrowth || g.beardGrowth || "medium"),
    maintenance: String(req.query.maintenance || g.maintenance || "medium"),
    hairLength: req.query.hairLength !== undefined ? Number(req.query.hairLength) : g.hairLength,
    beardLength: req.query.beardLength !== undefined ? Number(req.query.beardLength) : g.beardLength,
  });
  res.json(out);
});

/** Optional second opinion from Gemini Vision. The on-device face scan works without it. */
router.post("/ai-analyze", upload.single("photo"), async (req, res) => {
  if (!geminiEnabled()) throw new HttpError(503, "AI face analysis needs GEMINI_API_KEY — the on-device face scan works without it.", { code: "GEMINI_DISABLED" });
  if (!req.file) throw badRequest("Upload a clear, front-facing selfie");
  const hairIds = HAIR_STYLES.filter((h) => req.user.gender === "other" || h.gender === req.user.gender).map((h) => h.id);
  const prompt = `You are an expert barber and stylist. Look at this selfie and return STRICT JSON:
{
  "faceShape": one of ${JSON.stringify(FACE_SHAPE_IDS)},
  "confidence": number 0-1,
  "hairType": "straight"|"wavy"|"curly"|"coily",
  "undertone": "warm"|"cool"|"neutral",
  "hairStyles": up to 3 ids from ${JSON.stringify(hairIds)},
  "beardStyles": up to 3 ids from ${JSON.stringify(BEARD_STYLES.map((b) => b.id))} (empty array if the person presents as female),
  "notes": one or two friendly sentences explaining the recommendation
}`;
  let out;
  try {
    out = await geminiJson(prompt, [{ buffer: req.file.buffer, mimeType: req.file.mimetype }]);
  } catch (e) {
    throw new HttpError(502, `AI analysis failed: ${e.message}`);
  }
  res.json({
    faceShape: FACE_SHAPE_IDS.includes(out.faceShape) ? out.faceShape : "oval",
    confidence: Math.max(0, Math.min(1, Number(out.confidence) || 0.6)),
    hairType: ["straight", "wavy", "curly", "coily"].includes(out.hairType) ? out.hairType : null,
    undertone: ["warm", "cool", "neutral"].includes(out.undertone) ? out.undertone : null,
    hairStyles: (out.hairStyles || []).filter((id) => hairIds.includes(id)).slice(0, 3),
    beardStyles: (out.beardStyles || []).filter((id) => BEARD_STYLES.some((b) => b.id === id)).slice(0, 3),
    notes: String(out.notes || "").slice(0, 400),
  });
});

export default router;
