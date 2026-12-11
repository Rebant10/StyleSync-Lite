import { Router } from "express";
import { db } from "../db/index.js";
import { notFound } from "../lib/http.js";
import { ROLES } from "../services/wardrobe.js";

const router = Router();

const PUBLIC_ITEM_FIELDS = ["_id", "name", "category", "color", "pattern", "fit", "imageUrl", "brand", "watch", "perfume"];
const publicItem = (doc) => (doc ? Object.fromEntries(PUBLIC_ITEM_FIELDS.filter((k) => doc[k] !== undefined).map((k) => [k, doc[k]])) : null);

router.get("/:shareId", async (req, res) => {
  const outfit = await db.outfits.findOne({ shareId: String(req.params.shareId) });
  if (!outfit) throw notFound("This look is no longer shared");
  const owner = await db.users.findOne({ _id: outfit.userId });
  const ids = [...ROLES.map((r) => outfit.items?.[r]), ...(outfit.items?.accessories || [])].filter(Boolean);
  const docs = await db.clothes.find({ userId: outfit.userId, _id: { $in: ids } });
  const byId = new Map(docs.map((d) => [d._id, d]));
  res.json({
    name: outfit.name,
    occasion: outfit.occasion,
    time: outfit.time,
    city: outfit.city,
    weather: outfit.weather,
    explanation: outfit.explanation,
    tips: outfit.tips,
    match: outfit.match,
    createdAt: outfit.createdAt,
    owner: {
      firstName: String(owner?.name || "A StyleSync user").replace(/\s*\(demo\)/, "").split(" ")[0],
      gender: owner?.gender || "male",
      avatar: owner?.avatar || null,
      grooming: owner?.grooming ? { faceShape: owner.grooming.faceShape, hairType: owner.grooming.hairType } : null,
    },
    pieces: {
      ...Object.fromEntries(ROLES.map((r) => [r, publicItem(byId.get(outfit.items?.[r]))])),
      accessories: (outfit.items?.accessories || []).map((id) => publicItem(byId.get(id))).filter(Boolean),
    },
  });
});

export default router;
