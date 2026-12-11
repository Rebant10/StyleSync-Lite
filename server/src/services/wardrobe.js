import { db } from "../db/index.js";
import { seedItemsFor } from "../catalog/seeds.js";
import { badRequest } from "../lib/http.js";
import { seasonsFor, subMeta } from "../../../shared/taxonomy.js";

export const ROLES = ["top", "bottom", "onepiece", "outerwear", "footwear", "watch", "perfume"];

/** Items the recommender may use: anything whose type was never identified is left out until the user picks it. */
export async function listItems(userId) {
  const items = await db.clothes.find({ userId }, { sort: { createdAt: -1 } });
  return items.filter((i) => !i.analysis?.unknownType);
}

/** Resolve { role: itemId } (plus accessories: [ids]) into full item docs owned by the user. */
export async function hydratePieces(userId, refs = {}) {
  const ids = [...ROLES.map((r) => refs[r]).filter(Boolean), ...(refs.accessories || [])];
  if (!ids.length) return { pieces: {}, all: [] };
  const docs = await db.clothes.find({ userId, _id: { $in: ids } });
  const byId = new Map(docs.map((d) => [d._id, d]));
  const pieces = {};
  for (const role of ROLES) if (refs[role] && byId.has(refs[role])) pieces[role] = byId.get(refs[role]);
  pieces.accessories = (refs.accessories || []).map((id) => byId.get(id)).filter(Boolean);
  if (pieces.onepiece) {
    delete pieces.top;
    delete pieces.bottom;
  }
  return { pieces, all: docs };
}

export function refsFromPieces(pieces = {}) {
  const refs = {};
  for (const role of ROLES) if (pieces[role]?._id) refs[role] = pieces[role]._id;
  refs.accessories = (pieces.accessories || []).map((a) => a._id).filter(Boolean);
  return refs;
}

export function normaliseRefs(input = {}) {
  const refs = {};
  for (const role of ROLES) if (typeof input[role] === "string" && input[role]) refs[role] = input[role];
  refs.accessories = Array.isArray(input.accessories) ? input.accessories.filter((x) => typeof x === "string").slice(0, 4) : [];
  if (!refs.top && !refs.bottom && !refs.onepiece) throw badRequest("An outfit needs at least a top, bottom or one-piece");
  return refs;
}

export async function markWorn(userId, ids, at = new Date().toISOString()) {
  const unique = [...new Set(ids.filter(Boolean))];
  await db.clothes.updateMany({ userId, _id: { $in: unique } }, { $inc: { wearCount: 1 }, $set: { lastWornAt: at } });
  return unique.length;
}

export async function addStarterWardrobe(userId, gender) {
  const items = seedItemsFor(gender).map((i) => ({ ...i, userId, ...(i.category.main !== "perfume" && { season: seasonsFor(i).seasons }), seasonRule: SEASON_RULE }));
  return db.clothes.insertMany(items);
}

// Bumped when the season rules change, so items still on the rules' seasons are worked out again once.
export const SEASON_RULE = 1;

/** The seasons every item got before there were rules: by warmth alone, so tees said winter and never monsoon. */
function firstDefaultSeasons(sub) {
  const m = subMeta(sub);
  if (!m) return [];
  if (["perfume", "watch", "accessory"].includes(m.main)) return ["all"];
  return m.warmth >= 3 ? ["winter", "autumn"] : m.warmth <= 0.8 ? ["summer", "spring", "monsoon"] : ["spring", "autumn", "summer", "winter"];
}

const sameSet = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Items whose seasons were never changed by hand (still the old warmth-only default, or a sample item) get the
 * seasons the rules give them. Seasons someone chose are left alone.
 */
export async function refreshDefaultSeasons() {
  const items = await db.clothes.find({});
  let n = 0;
  for (const item of items) {
    if ((item.seasonRule || 0) >= SEASON_RULE) continue;
    const set = { seasonRule: SEASON_RULE };
    const main = item.category?.main;
    const untouched = item.source === "starter" || sameSet(item.season, firstDefaultSeasons(item.category?.sub));
    if (main !== "perfume" && untouched) {
      const seasons = seasonsFor(item).seasons;
      if (!sameSet(seasons, item.season)) {
        set.season = seasons;
        n++;
      }
    }
    await db.clothes.updateOne({ _id: item._id }, { $set: set });
  }
  if (n) console.log(`[wardrobe] worked out the seasons of ${n} item${n === 1 ? "" : "s"} again (warmth, rain and mud, not warmth alone)`);
}
