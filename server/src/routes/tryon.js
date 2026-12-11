import { Router } from "express";
import multer from "multer";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { publicUser, requireAuth } from "../lib/auth.js";
import { GeminiNeedsBilling, geminiEnabled, geminiImage, geminiImagesAvailable } from "../lib/gemini.js";
import { badRequest, HttpError } from "../lib/http.js";
import { readImage, storeImage } from "../lib/images.js";
import { itemLabel } from "../../../shared/taxonomy.js";
import { beardStyle, hairStyle } from "../../../shared/grooming.js";
import { hydratePieces, normaliseRefs, ROLES } from "../services/wardrobe.js";

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const imageError = (e, what) =>
  e instanceof GeminiNeedsBilling ? new HttpError(402, e.message, { code: e.code }) : new HttpError(502, `${what}: ${e.message}`);

const needKey = () =>
  new HttpError(503, "Photo try-on uses Google Gemini. Add GEMINI_API_KEY to server/.env to enable it — the My Model avatar try-on works without it.", {
    code: "GEMINI_DISABLED",
  });

function parseRefs(raw) {
  try {
    return normaliseRefs(typeof raw === "string" ? JSON.parse(raw) : raw || {});
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw badRequest("items must be a JSON object of wardrobe item ids");
  }
}

const describe = (item) => {
  const parts = [itemLabel(item)];
  if (item.color?.length) parts.push(`colour: ${item.color.join(" / ")}`);
  if (item.pattern && item.pattern !== "solid") parts.push(`pattern: ${item.pattern}`);
  if (item.fit && item.fit !== "regular") parts.push(`${item.fit} fit`);
  return parts.join(", ");
};

router.get("/status", (req, res) => {
  res.json({
    photo: geminiImagesAvailable(),
    reason: !geminiEnabled() ? "no-key" : geminiImagesAvailable() ? null : "billing",
    model: geminiEnabled() ? config.geminiImageModel : null,
    hasModelPhoto: Boolean(req.user.modelPhoto),
  });
});

/** Store the user's own full-body photo so they can re-use it as their personal try-on model. */
router.post("/model-photo", upload.single("photo"), async (req, res) => {
  if (!req.file) throw badRequest("Upload a full-body photo (JPG, PNG or WebP)");
  const stored = await storeImage(req.file.buffer, "model");
  const user = await db.users.updateOne({ _id: req.userId }, { $set: { modelPhoto: stored.url } });
  res.json(publicUser(user));
});

router.delete("/model-photo", async (req, res) => {
  const user = await db.users.updateOne({ _id: req.userId }, { $unset: { modelPhoto: "" } });
  res.json(publicUser(user));
});

/**
 * Photo try-on. mode=me puts the outfit on the user's own photo (uploaded now or saved earlier);
 * mode=model generates a fashion model matching the user's avatar wearing the complete outfit.
 */
router.post("/photo", upload.single("photo"), async (req, res) => {
  if (!geminiEnabled()) throw needKey();
  const mode = req.body.mode === "model" ? "model" : "me";
  const refs = parseRefs(req.body.items);
  const { pieces } = await hydratePieces(req.userId, refs);
  const ordered = [...ROLES.map((r) => pieces[r]).filter(Boolean), ...(pieces.accessories || [])].filter(
    (i) => i.category?.main !== "perfume",
  );
  if (!ordered.length) throw badRequest("Pick at least one garment from your wardrobe");

  let person = null;
  if (mode === "me") {
    if (req.file) person = { buffer: req.file.buffer, mimeType: req.file.mimetype };
    else if (req.user.modelPhoto) person = await readImage(req.user.modelPhoto);
    if (!person) throw badRequest("Upload a full-body photo of yourself, or switch to AI model mode");
  }

  const garmentImages = [];
  const lines = [];
  for (const item of ordered) {
    let img = null;
    if (item.imageUrl) img = await readImage(item.imageUrl).catch(() => null);
    if (img) {
      garmentImages.push(img);
      lines.push(`- Reference image ${garmentImages.length + (person ? 1 : 0)}: ${describe(item)}`);
    } else {
      lines.push(`- (no photo) ${describe(item)}`);
    }
  }

  const avatar = req.user.avatar || {};
  const gender = req.user.gender === "female" ? "woman" : req.user.gender === "male" ? "man" : "person";
  const hair = hairStyle(avatar.hairStyle)?.name;
  const beard = beardStyle(avatar.beardStyle)?.name;
  const prompt =
    mode === "me"
      ? `Virtual try-on. Image 1 is a photo of a real person. The other images are clothing and accessory items from their wardrobe.
Create one photorealistic image of THE SAME PERSON from image 1 wearing ALL of these items together as a single complete outfit:
${lines.join("\n")}
Rules: keep the person's face, identity, skin tone, hair, body shape and pose exactly the same. Replace only their clothing, shoes and accessories. Match each garment's colour, pattern and silhouette faithfully. Natural fabric drape and realistic lighting. Full body visible, head to toe. No text, no watermark.`
      : `Fashion lookbook photo. Generate one photorealistic, full-body (head to toe) studio photo of a ${gender} model with a ${
          avatar.build || req.user.bodyType || "regular"
        } build${hair ? `, ${hair} hairstyle` : ""}${beard && beard !== "Clean Shave" && gender !== "woman" ? `, ${beard}` : ""}, wearing ALL of these items together as a single complete outfit:
${lines.join("\n")}
The attached images are the exact items — reproduce their colour, pattern and silhouette faithfully. Relaxed natural pose, soft studio light, neutral light-grey backdrop. No text, no watermark.`;

  const images = person ? [person, ...garmentImages] : garmentImages;
  let result;
  try {
    result = await geminiImage(prompt, images);
  } catch (e) {
    throw imageError(e, "The try-on model could not render this look");
  }
  res.json({ image: `data:${result.mimeType};base64,${result.data}`, note: result.text || null, mode, items: ordered.map((i) => i._id) });
});

/** Preview a hairstyle / beard on a selfie. */
router.post("/hair", upload.single("photo"), async (req, res) => {
  if (!geminiEnabled()) throw needKey();
  if (!req.file) throw badRequest("Upload a clear, front-facing selfie");
  const hair = hairStyle(String(req.body.hairStyle || ""));
  const beard = beardStyle(String(req.body.beardStyle || ""));
  if (!hair && !beard) throw badRequest("Choose a hairstyle or beard style to preview");
  const colour = /^#[0-9a-f]{6}$/i.test(req.body.hairColor || "") ? req.body.hairColor : null;
  const changes = [
    hair && `Hairstyle: ${hair.name} — ${hair.ask}`,
    colour && `Hair colour: approximately ${colour}`,
    beard && (beard.id === "none" ? "Facial hair: completely clean-shaven" : `Facial hair: ${beard.name} — ${beard.ask}`),
  ].filter(Boolean);
  const prompt = `Barbershop / salon preview. Edit this selfie so the same person has:
${changes.join("\n")}
Keep their face, identity, expression, skin, clothing, lighting and background exactly the same — change only the hair${beard ? " and facial hair" : ""}. Photorealistic, natural hairline. No text.`;
  let result;
  try {
    result = await geminiImage(prompt, [{ buffer: req.file.buffer, mimeType: req.file.mimetype }]);
  } catch (e) {
    throw imageError(e, "Could not render the hairstyle preview");
  }
  res.json({ image: `data:${result.mimeType};base64,${result.data}`, note: result.text || null });
});

export default router;
