import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { SAMPLE_LOOKS, SAMPLE_PEOPLE } from "@/lib/samples";
import { ModelImage, ModelView } from "@/components/model3d/ModelView";

const it = (main, sub, color, extra = {}) => ({ category: { main, sub }, color: Array.isArray(color) ? color : [color], pattern: "solid", ...extra });
const EXTRA = {
  street: { top: it("top", "hoodie", "olive"), bottom: it("bottom", "joggers", "black"), footwear: it("footwear", "sports shoes", ["black", "red"]), accessories: [it("accessory", "cap", "black")] },
  winter: { top: it("top", "turtleneck", "cream"), bottom: it("bottom", "chinos", "khaki"), outerwear: it("outerwear", "coat", "camel"), footwear: it("footwear", "boots", "brown"), accessories: [it("accessory", "scarf", "maroon")] },
  summer: { top: it("top", "linen shirt", "sky blue", { pattern: "striped", color: ["sky blue", "white"] }), bottom: it("bottom", "shorts", "beige"), footwear: it("footwear", "sandals", "tan"), accessories: [it("accessory", "sunglasses", "black")] },
  party: { onepiece: it("onepiece", "bodycon dress", "black"), footwear: it("footwear", "heels", "black"), accessories: [it("accessory", "necklace", "gold")] },
  lehenga: { onepiece: it("onepiece", "lehenga", ["maroon", "gold"], { pattern: "embroidered" }), footwear: it("footwear", "juttis", "gold") },
  kurta: { top: it("top", "kurta", "mustard"), bottom: it("bottom", "churidar", "white"), outerwear: it("outerwear", "nehru jacket", "navy"), footwear: it("footwear", "kolhapuris", "tan") },
  puffer: { top: it("top", "graphic tee", ["white", "red"], { pattern: "graphic" }), bottom: it("bottom", "cargo pants", "olive"), outerwear: it("outerwear", "puffer jacket", "navy"), footwear: it("footwear", "sneakers", "white"), accessories: [it("accessory", "backpack", "black")] },
  maxi: { onepiece: it("onepiece", "maxi dress", "coral", { pattern: "floral", color: ["coral", "white"] }), footwear: it("footwear", "sandals", "tan"), accessories: [it("accessory", "tote bag", "beige")] },
  polo: { top: it("top", "polo", "navy"), bottom: it("bottom", "chinos", "beige"), footwear: it("footwear", "loafers", "brown"), watch: it("watch", "diver watch", "silver", { watch: { strap: "metal", metal: "silver", dial: "blue" } }), accessories: [it("accessory", "belt", "brown")] },
  skirt: { top: it("top", "crop top", "white"), bottom: it("bottom", "midi skirt", "sage"), footwear: it("footwear", "sneakers", "white"), accessories: [it("accessory", "bracelet", "silver")] },
  base: {},
};

/** Developer page for checking the 3D model: /lab/model?g=female&look=brunch */
export default function ModelLab() {
  const [q] = useSearchParams();
  const g = q.get("g") === "female" ? "female" : "male";
  const looks = useMemo(() => ({ ...SAMPLE_LOOKS, ...EXTRA }), []);
  const lookId = q.get("look") || "interview";
  const person = useMemo(() => {
    const p = structuredClone(SAMPLE_PEOPLE[g]);
    if (q.get("hair")) p.avatar.hairStyle = q.get("hair");
    if (q.get("beard")) p.avatar.beardStyle = q.get("beard");
    if (q.get("skin")) p.avatar.skinTone = `#${q.get("skin")}`;
    if (q.get("face")) p.grooming.faceShape = q.get("face");
    if (q.get("build")) p.avatar.build = q.get("build");
    if (q.get("fade")) p.avatar.hairFade = q.get("fade");
    if (q.get("bfade")) p.avatar.beardFade = q.get("bfade");
    if (q.get("cm")) p.avatar.heightCm = Number(q.get("cm"));
    if (q.get("kg")) p.avatar.weightKg = Number(q.get("kg"));
    return p;
  }, [g, q]);
  const kind = q.get("kind") || "full";
  const only = q.get("only");
  const az = q.get("az") ? Number(q.get("az")) : undefined;
  const opts = useMemo(() => (q.get("len") || q.get("blen") ? { hairLength: q.get("len") ? Number(q.get("len")) : undefined, beardLength: q.get("blen") ? Number(q.get("blen")) : undefined } : undefined), [q]);
  // ?items=<id>,<id> dresses the model in the signed-in user's own wardrobe items.
  const ids = q.get("items");
  const [mine, setMine] = useState(null);
  useEffect(() => {
    if (ids) api.get("/clothes").then(setMine, () => setMine([]));
  }, [ids]);
  const outfit = useMemo(() => {
    if (!ids) return looks[lookId];
    if (!mine) return null;
    const o = {};
    for (const id of ids.split(",")) {
      const item = mine.find((i) => i._id === id || i._id.startsWith(id));
      if (!item) continue;
      if (item.category.main === "accessory") (o.accessories ||= []).push(item);
      else o[item.category.main] = item;
    }
    return o;
  }, [ids, mine, looks, lookId]);

  if (!outfit) return null;
  if (only === "live") {
    return (
      <div className="h-dvh w-full bg-gradient-to-b from-muted/40 to-background">
        <ModelView profile={person} outfit={outfit} kind={kind} live opts={opts} azimuth={az} />
      </div>
    );
  }
  if (only === "still") {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-gradient-to-b from-muted/40 to-background">
        <ModelImage profile={person} outfit={outfit} kind={kind} opts={opts} azimuth={az} ghost={q.get("ghost") === "1"} size={kind === "head" || kind === "feet" || kind === "wrist" ? [600, 600] : kind === "bust" ? [720, 800] : [520, 960]} />
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-gradient-to-b from-muted/40 to-background p-4">
      <h1 className="mb-3 text-lg font-semibold">Model lab · {g}</h1>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {Object.entries(looks).map(([id, look]) => (
          <figure key={id} className="rounded-lg border bg-card p-1">
            <div className="aspect-[3/5]">
              <ModelView profile={person} outfit={look} kind={kind} opts={opts} azimuth={az} />
            </div>
            <figcaption className="text-center text-xs text-muted-foreground">{id}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
