import { useId, useMemo } from "react";
import { colorHex, isDark, shade } from "@shared/colors.js";
import { cn } from "@/lib/utils";
import { CX, headGeometry, headPath, limbPath, skeleton, torsoPath } from "./geometry";
import { Beard, DEFAULT_HAIR, HairBack, HairFront } from "./hair";
import { Accessory, Belt, Bottom, Feet, OnePiece, Outerwear, Shoes, Top, Watch } from "./garments";

const TUCK_TOPS = new Set(["shirt", "formal shirt", "blouse", "linen shirt"]);
const TUCK_BOTTOMS = new Set(["trousers", "chinos", "skirt", "midi skirt", "wide-leg pants"]);
const PATTERNED = new Set(["striped", "checked", "floral", "printed", "denim", "embroidered"]);

function specOf(item, defs, uid) {
  if (!item) return null;
  const color = colorHex(item.color?.[0] || "gray");
  const second = item.color?.[1] ? colorHex(item.color[1]) : null;
  let pattern = item.pattern || "solid";
  if (pattern === "solid" && /denim/.test(item.color?.[0] || "")) pattern = "denim";
  const accent = second || (pattern === "striped" ? (isDark(color) ? shade(color, 0.75) : shade(color, -0.55)) : shade(color, -0.25));
  let fill = color;
  if (PATTERNED.has(pattern)) {
    const id = `${uid}-p${defs.length}`;
    defs.push({ id, pattern, color, accent });
    fill = `url(#${id})`;
  }
  return { sub: item.category?.sub, main: item.category?.main, color, accent, pattern, fill, fit: item.fit, name: item.name || "" };
}

function PatternDef({ id, pattern, color, accent }) {
  switch (pattern) {
    case "striped":
      return (
        <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill={color} />
          <rect width="8" height="3" fill={accent} />
        </pattern>
      );
    case "checked":
      return (
        <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill={color} />
          <rect width="12" height="4" fill={accent} opacity="0.45" />
          <rect width="4" height="12" fill={accent} opacity="0.45" />
        </pattern>
      );
    case "floral":
      return (
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill={color} />
          {[
            [3.5, 3.5],
            [10.5, 10.5],
          ].map(([x, y]) => (
            <g key={x} fill={accent}>
              <circle cx={x - 1.3} cy={y} r="1.1" />
              <circle cx={x + 1.3} cy={y} r="1.1" />
              <circle cx={x} cy={y - 1.3} r="1.1" />
              <circle cx={x} cy={y + 1.3} r="1.1" />
              <circle cx={x} cy={y} r="0.8" fill="#fff3c4" />
            </g>
          ))}
        </pattern>
      );
    case "printed":
      return (
        <pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
          <rect width="10" height="10" fill={color} />
          <circle cx="2.5" cy="2.5" r="1.3" fill={accent} />
          <circle cx="7.5" cy="7.5" r="1.3" fill={accent} />
        </pattern>
      );
    case "denim":
      return (
        <pattern id={id} width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" fill={color} />
          <path d="M0,4 L4,0" stroke={shade(color, 0.22)} strokeWidth="0.6" opacity="0.6" />
        </pattern>
      );
    case "embroidered":
      return (
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill={color} />
          <g fill="#d4af37" opacity="0.85">
            <circle cx="7" cy="5.5" r="0.9" />
            <circle cx="5.5" cy="7" r="0.9" />
            <circle cx="8.5" cy="7" r="0.9" />
            <circle cx="7" cy="8.5" r="0.9" />
          </g>
        </pattern>
      );
    default:
      return null;
  }
}

/**
 * "My Model" — a parametric avatar that wears the user's actual wardrobe items.
 * profile: { gender, avatar: { skinTone, hairStyle, hairColor, beardStyle, build }, grooming: { faceShape } }
 * outfit:  { top, bottom, onepiece, outerwear, footwear, watch, accessories[] } (wardrobe item docs)
 */
export function Avatar({ profile, outfit = {}, className, title, ghost = false, viewBox, showFloor = true, bg }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gender = profile?.gender === "female" ? "female" : profile?.gender === "other" ? "other" : "male";
  const av = profile?.avatar || {};
  const skin = av.skinTone || (gender === "female" ? "#c68a5f" : "#b97a56");
  const hairColor = av.hairColor || "#1e1410";
  const hairStyle = av.hairStyle || DEFAULT_HAIR[gender];
  const beardStyle = gender === "female" ? "none" : av.beardStyle || "none";
  const build = av.build || profile?.bodyType || "regular";
  const faceShape = profile?.grooming?.faceShape || av.faceShape || "oval";

  const model = useMemo(() => {
    const sk = skeleton({ gender: gender === "female" ? "female" : "male", build });
    const g = headGeometry(faceShape, gender === "female");
    const defs = [];
    const o = outfit || {};
    const one = o.onepiece ? specOf(o.onepiece, defs, uid) : null;
    const top = !one && o.top ? specOf(o.top, defs, uid) : null;
    const bottom = !one && o.bottom ? specOf(o.bottom, defs, uid) : null;
    const outer = o.outerwear ? specOf(o.outerwear, defs, uid) : null;
    const shoes = o.footwear ? specOf(o.footwear, defs, uid) : null;
    const accessories = (o.accessories || []).filter(Boolean).map((a) => ({ item: a, hex: colorHex(a.color?.[0] || "black") }));
    const belt = accessories.find((a) => a.item.category?.sub === "belt");
    const tucked = Boolean(top && bottom && TUCK_TOPS.has(top.sub) && (TUCK_BOTTOMS.has(bottom.sub) || belt));
    return { sk, g, defs, one, top, bottom, outer, shoes, accessories, belt, tucked };
  }, [gender, build, faceShape, outfit, uid]);

  const { sk, g, defs, one, top, bottom, outer, shoes, accessories, belt, tucked } = model;
  const shadeId = `${uid}-shade`;
  const hairGrad = `${uid}-hair`;
  const skinShadow = shade(skin, -0.16);
  const r = { shadeId, skin, inner: top?.fill || one?.fill || "#3a3a46", bg: bg || "transparent" };
  const base = { sub: "tank top", color: "#4a4a57", accent: "#4a4a57", fill: "#4a4a57", pattern: "solid" };
  const baseShorts = { sub: "shorts", color: "#3a3a46", accent: "#3a3a46", fill: "#3a3a46", pattern: "solid" };
  const watch = outfit?.watch;
  const strapHex = watch ? watch.watch?.strapHex || colorHex(watch.watch?.strapColor || watch.color?.[1] || watch.color?.[0] || "black") : null;
  const lipColor = gender === "female" ? shade("#b8505f", isDark(skin) ? -0.2 : 0) : shade(skin, -0.38);

  const bottomLayer = one ? <OnePiece sk={sk} spec={one} r={r} /> : bottom ? <Bottom sk={sk} spec={bottom} r={r} /> : !ghost && <Bottom sk={sk} spec={baseShorts} r={r} />;
  const topLayer = one ? null : top ? <Top sk={sk} spec={top} r={r} tucked={tucked} /> : !ghost && <Top sk={sk} spec={base} r={r} />;

  return (
    <svg viewBox={viewBox || "0 0 200 470"} className={cn("h-full w-full", className)} role="img" aria-label={title || "Outfit on your model"}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id={shadeId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
          <stop offset="0.42" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id={hairGrad} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={shade(hairColor, 0.18)} />
          <stop offset="1" stopColor={hairColor} />
        </linearGradient>
        <radialGradient id={`${uid}-floor`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        {defs.map((d) => (
          <PatternDef key={d.id} {...d} />
        ))}
      </defs>

      {showFloor && !ghost && <ellipse cx={CX} cy={sk.Y.sole + 2} rx={50} ry={7} fill={`url(#${uid}-floor)`} />}

      {!ghost && <HairBack style={hairStyle} g={g} color={hairColor} />}
      {!ghost && one?.sub === "saree" && (
        <path d={`M${CX + sk.sw - 2},108 L${CX + sk.sw + 12},116 L${CX + sk.sw + 20},300 L${CX + sk.sw + 8},304 Z`} fill={one.fill} />
      )}

      {!ghost && (
        <g>
          {sk.legs.map((leg, i) => (
            <path key={`l${i}`} d={limbPath(leg, 0)} fill={skin} />
          ))}
          {!shoes && <Feet sk={sk} skin={skin} />}
          <path d={torsoPath(sk, { yBottom: sk.Y.hip + 10, ease: -0.5, neckW: 7 })} fill={skin} />
          {sk.arms.map((arm, i) => (
            <g key={`a${i}`}>
              <path d={limbPath(arm, 0)} fill={skin} />
              <ellipse cx={arm[2].x + (i ? 0.8 : -0.8)} cy={arm[2].y + 9.5} rx={sk.f ? 4.6 : 5.4} ry={sk.f ? 8.4 : 9.4} fill={skin} />
              <ellipse cx={arm[2].x + (i ? -3.2 : 3.2)} cy={arm[2].y + 6} rx={1.8} ry={3.6} fill={skin} transform={`rotate(${i ? 18 : -18} ${arm[2].x} ${arm[2].y + 6})`} />
            </g>
          ))}
          <path d={`M${CX - 7.5},80 L${CX + 7.5},80 L${CX + 8.5},104 L${CX - 8.5},104 Z`} fill={skin} />
          <path d={`M${CX - 7.5},86 Q${CX},96 ${CX + 7.5},86 L${CX + 7.5},90 Q${CX},99 ${CX - 7.5},90 Z`} fill={skinShadow} opacity="0.55" />
        </g>
      )}

      {shoes && <Shoes sk={sk} spec={shoes} r={r} />}
      {tucked ? (
        <>
          {topLayer}
          {bottomLayer}
          {belt && <Belt sk={sk} hex={belt.hex} />}
        </>
      ) : (
        <>
          {bottomLayer}
          {topLayer}
        </>
      )}
      {outer && <Outerwear sk={sk} spec={outer} r={r} />}
      {accessories.map((a, i) => (
        <Accessory key={`acc${i}`} sk={sk} g={g} item={a.item} hex={a.hex} layer="body" />
      ))}
      {watch && <Watch sk={sk} item={watch} strapHex={strapHex} />}

      {!ghost && (
        <g>
          {[-1, 1].map((s) => (
            <ellipse key={s} cx={CX + s * (g.cw - 0.5)} cy={66} rx={3.6} ry={6.4} fill={shade(skin, -0.06)} />
          ))}
          <path d={headPath(g)} fill={skin} />
          <path d={headPath(g)} fill={`url(#${shadeId})`} opacity="0.6" />
          {[-1, 1].map((s) => (
            <g key={`e${s}`}>
              <path d={`M${CX + s * 12.5},${56.5} Q${CX + s * 8},${54} ${CX + s * 3.8},${56.3}`} stroke={shade(hairColor, 0.05)} strokeWidth={gender === "female" ? 1.2 : 1.7} fill="none" strokeLinecap="round" />
              <ellipse cx={CX + s * 8} cy={63.4} rx={2.1} ry={2.5} fill="#1b1414" />
              <circle cx={CX + s * 8 + 0.7} cy={62.6} r={0.65} fill="#ffffff" />
              {gender === "female" && <path d={`M${CX + s * 10.6},61.6 l${s * 1.6},-1.2`} stroke="#1b1414" strokeWidth="0.8" strokeLinecap="round" />}
            </g>
          ))}
          <path d={`M${CX - 0.6},64 Q${CX - 1.8},70 ${CX - 2.6},72.2 Q${CX},73.6 ${CX + 2.6},72.2`} stroke={shade(skin, -0.28)} strokeWidth="0.9" fill="none" strokeLinecap="round" />
          {gender === "female" && [-1, 1].map((s) => <ellipse key={`b${s}`} cx={CX + s * 12} cy={72} rx={3.4} ry={2} fill="#e27a8a" opacity="0.22" />)}
          <Beard style={beardStyle} g={g} color={hairColor} />
          <path d={`M${CX - 5},79.2 Q${CX},${gender === "female" ? 82.6 : 81.8} ${CX + 5},79.2 Q${CX},80.4 ${CX - 5},79.2 Z`} fill={lipColor} stroke={lipColor} strokeWidth="0.6" strokeLinejoin="round" />
          <HairFront style={hairStyle} g={g} color={hairColor} gradientId={hairGrad} />
          {accessories.map((a, i) => (
            <Accessory key={`f${i}`} sk={sk} g={g} item={a.item} hex={a.hex} layer="face" />
          ))}
        </g>
      )}
    </svg>
  );
}

/** Ghost-mannequin product drawing of a single garment (used when an item has no photo). */
export const GHOST_VIEWBOX = {
  top: "38 86 124 170",
  onepiece: "20 86 160 370",
  bottom: "52 182 96 272",
  outerwear: "30 86 140 270",
  footwear: "70 420 60 40",
};
