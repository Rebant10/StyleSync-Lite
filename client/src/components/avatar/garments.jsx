import { shade, isDark } from "@shared/colors.js";
import { CX, halfWidthAt, limbPath, polygon, sliceLimb, smoothClosed, torsoPath } from "./geometry";

// Each renderer receives (sk, spec, r) where spec = { sub, fill, color, accent, pattern, name }
// and r = { shadeId, skin, inner } helpers from the Avatar.

const P = (x, y) => ({ x, y });

export function Cloth({ d, fill, r, stroke, opacity }) {
  return (
    <g opacity={opacity}>
      <path d={d} fill={fill} stroke={stroke} strokeWidth={stroke ? 0.6 : undefined} />
      <path d={d} fill={`url(#${r.shadeId})`} />
    </g>
  );
}

const sleeves = (sk, t, ease, flareEnd = 0) => sk.arms.map((arm) => limbPath(sliceLimb(arm, 0, t), ease, { flareEnd }));

function Sleeves({ sk, spec, r, t, ease = 3, cuff, flareEnd = 0 }) {
  if (t <= 0) return null;
  return (
    <g>
      {sleeves(sk, t, ease, flareEnd).map((d, i) => (
        <Cloth key={i} d={d} fill={spec.fill} r={r} />
      ))}
      {cuff &&
        sk.arms.map((arm, i) => (
          <path key={`c${i}`} d={limbPath(sliceLimb(arm, t - 0.05, t), ease + 0.3)} fill={cuff} />
        ))}
    </g>
  );
}

const neckline = (r, w = 8, depth = 9, y = 100) => <path d={`M${CX - w},${y} Q${CX},${y + depth * 2} ${CX + w},${y} Z`} fill={r.skin} />;

function Placket({ y1, y2, color, buttons = true }) {
  const n = Math.max(2, Math.floor((y2 - y1) / 20));
  return (
    <g>
      <line x1={CX} y1={y1} x2={CX} y2={y2} stroke={color} strokeWidth="0.7" />
      {buttons && Array.from({ length: n }, (_, i) => <circle key={i} cx={CX + 1.4} cy={y1 + 6 + i * 20} r="1.1" fill={color} />)}
    </g>
  );
}

const ribColor = (c) => shade(c, isDark(c) ? 0.12 : -0.12);

/** Soft shadow along a torsoPath hem so light tops stay readable over light bottoms. */
function HemShadow({ sk, y, ease, color }) {
  const hx = halfWidthAt(sk, y) + ease;
  return <path d={`M${CX - hx},${y} Q${CX},${y + 3} ${CX + hx},${y}`} fill="none" stroke={shade(color, -0.3)} strokeWidth="1.1" opacity="0.55" strokeLinecap="round" />;
}

// ─── Tops ─────────────────────────────────────────────────────────────────────

export function Top({ sk, spec, r, tucked }) {
  const { sub } = spec;
  const fitEase = spec.fit === "oversized" ? 4.5 : spec.fit === "slim" ? 1 : spec.fit === "relaxed" ? 3 : 2;
  const hem = tucked ? sk.Y.waist + 6 : sk.Y.hip + 10;
  const line = shade(spec.color, -0.32);

  if (["t-shirt", "graphic tee", "polo", "crop top", "tank top"].includes(sub)) {
    const crop = sub === "crop top";
    const tank = sub === "tank top";
    const d = torsoPath(sk, { yBottom: crop ? sk.Y.waist - 16 : hem, ease: tank ? -1 : fitEase, neckW: tank ? 10 : 8 });
    return (
      <g>
        <Sleeves sk={sk} spec={spec} r={r} t={tank ? 0 : crop ? 0.22 : spec.fit === "oversized" ? 0.42 : 0.31} ease={3.2} flareEnd={1} />
        <Cloth d={d} fill={spec.fill} r={r} />
        <HemShadow sk={sk} y={crop ? sk.Y.waist - 16 : hem} ease={tank ? -1 : fitEase} color={spec.color} />
        {tank ? neckline(r, 10, 12) : neckline(r, 7.5, sub === "polo" ? 4 : 6.5)}
        {!tank && <path d={`M${CX - 7.5},100 Q${CX},${sub === "polo" ? 108 : 113} ${CX + 7.5},100`} fill="none" stroke={ribColor(spec.color)} strokeWidth="1.6" />}
        {sub === "polo" && (
          <g>
            <path d={`M${CX - 9},99 L${CX - 1},106 L${CX - 9},110 Z M${CX + 9},99 L${CX + 1},106 L${CX + 9},110 Z`} fill={shade(spec.color, 0.08)} stroke={line} strokeWidth="0.5" />
            <Placket y1={106} y2={128} color={line} />
          </g>
        )}
        {sub === "graphic tee" && (
          <g>
            <rect x={CX - 13} y={132} width={26} height={22} rx={4} fill={spec.accent} opacity="0.9" />
            <circle cx={CX - 4} cy={141} r={4.5} fill={shade(spec.accent, 0.4)} />
            <path d={`M${CX + 1},${148} l4,-7 l4,7 Z`} fill={shade(spec.accent, -0.35)} />
          </g>
        )}
      </g>
    );
  }

  if (["shirt", "formal shirt", "linen shirt"].includes(sub)) {
    const rolled = sub === "linen shirt";
    const d = torsoPath(sk, { yBottom: hem, ease: fitEase + 0.5, neckW: 7 });
    return (
      <g>
        <Sleeves sk={sk} spec={spec} r={r} t={rolled ? 0.66 : 0.97} ease={2.6} cuff={shade(spec.color, -0.06)} />
        <Cloth d={d} fill={spec.fill} r={r} />
        <HemShadow sk={sk} y={hem} ease={fitEase + 0.5} color={spec.color} />
        {neckline(r, 6, 5)}
        <Placket y1={108} y2={hem - 4} color={line} />
        <path d={`M${CX - 8.5},97 L${CX - 0.5},110 L${CX - 11},108 Z M${CX + 8.5},97 L${CX + 0.5},110 L${CX + 11},108 Z`} fill={shade(spec.color, 0.1)} stroke={line} strokeWidth="0.5" />
        {sub === "formal shirt" && <path d={`M${CX - sk.cw + 8},126 h9`} stroke={line} strokeWidth="0.6" />}
      </g>
    );
  }

  if (sub === "blouse") {
    const d = torsoPath(sk, { yBottom: hem, ease: fitEase + 1, neckW: 8 });
    return (
      <g>
        <Sleeves sk={sk} spec={spec} r={r} t={0.95} ease={3.6} flareEnd={1.5} cuff={shade(spec.color, -0.05)} />
        <Cloth d={d} fill={spec.fill} r={r} />
        <HemShadow sk={sk} y={hem} ease={fitEase + 1} color={spec.color} />
        <path d={`M${CX - 8},100 L${CX},122 L${CX + 8},100 Z`} fill={r.skin} />
        <path d={`M${CX - 2},116 q-9,4 -8,14 M${CX + 2},116 q9,4 7,15`} stroke={spec.color} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        <circle cx={CX} cy={116} r={2.6} fill={shade(spec.color, -0.08)} />
      </g>
    );
  }

  if (["hoodie", "sweatshirt", "sweater", "turtleneck"].includes(sub)) {
    const knit = sub === "sweater" || sub === "turtleneck";
    const ease = spec.fit === "oversized" ? 5.5 : 3.6;
    const d = torsoPath(sk, { yBottom: sk.Y.hip + 12, ease, neckW: 8 });
    const rib = ribColor(spec.color);
    return (
      <g>
        {sub === "hoodie" && <path d={`M${CX - 17},110 C${CX - 19},92 ${CX - 9},88 ${CX},90 C${CX + 9},88 ${CX + 19},92 ${CX + 17},110 Z`} fill={shade(spec.color, -0.14)} />}
        <Sleeves sk={sk} spec={spec} r={r} t={0.97} ease={ease} cuff={rib} />
        <Cloth d={d} fill={spec.fill} r={r} />
        <path d={torsoPath(sk, { yBottom: sk.Y.hip + 12, ease: ease + 0.2, neckW: 8 })} fill="none" />
        <rect x={CX - halfWidthAt(sk, sk.Y.hip + 6) - ease} y={sk.Y.hip + 5} width={(halfWidthAt(sk, sk.Y.hip + 6) + ease) * 2} height={7} fill={rib} rx={1.5} />
        {sub === "turtleneck" ? (
          <rect x={CX - 8.5} y={86} width={17} height={18} rx={4} fill={spec.color} stroke={rib} strokeWidth="0.8" />
        ) : (
          <>
            {neckline(r, 7.5, 6)}
            <path d={`M${CX - 7.5},100 Q${CX},112 ${CX + 7.5},100`} fill="none" stroke={rib} strokeWidth="2" />
          </>
        )}
        {sub === "hoodie" && (
          <g>
            <path d={`M${CX - 4},108 l-1,26 M${CX + 4},108 l1,26`} stroke={shade(spec.color, 0.35)} strokeWidth="1.1" strokeLinecap="round" />
            <path d={`M${CX - 19},196 L${CX + 19},196 L${CX + 24},224 L${CX - 24},224 Z`} fill={shade(spec.color, -0.07)} stroke={shade(spec.color, -0.2)} strokeWidth="0.5" />
          </g>
        )}
        {knit && [-14, -5, 5, 14].map((x) => <line key={x} x1={CX + x} y1={120} x2={CX + x} y2={sk.Y.hip + 4} stroke={shade(spec.color, -0.1)} strokeWidth="0.6" opacity="0.6" />)}
      </g>
    );
  }

  if (["kurta", "kurti"].includes(sub)) {
    const bottom = sub === "kurta" ? 322 : 300;
    const d = torsoPath(sk, { yBottom: bottom, ease: 3, flare: 0.22, neckW: 6.5 });
    const trim = spec.pattern === "embroidered" ? "#d4af37" : shade(spec.color, -0.2);
    const hx = halfWidthAt(sk, sk.Y.hip) + 3 + (bottom - sk.Y.hip) * 0.22;
    return (
      <g>
        <Sleeves sk={sk} spec={spec} r={r} t={sub === "kurti" ? 0.75 : 0.95} ease={2.6} cuff={trim} />
        <Cloth d={d} fill={spec.fill} r={r} />
        <rect x={CX - 6.5} y={95} width={13} height={6} rx={1.5} fill={shade(spec.color, -0.08)} stroke={trim} strokeWidth="0.6" />
        <path d={`M${CX},101 L${CX},150`} stroke={trim} strokeWidth="2" />
        {[110, 122, 134, 146].map((y) => <circle key={y} cx={CX} cy={y} r={1.1} fill={spec.pattern === "embroidered" ? "#fff3c4" : shade(spec.color, 0.35)} />)}
        <path d={`M${CX - hx + 1},${bottom - 1} l3,-44 M${CX + hx - 1},${bottom - 1} l-3,-44`} stroke={r.bg} strokeWidth="1.6" />
        <path d={`M${CX - hx},${bottom - 3} Q${CX},${bottom + 1} ${CX + hx},${bottom - 3}`} stroke={trim} strokeWidth="2" fill="none" />
      </g>
    );
  }

  // generic fallback
  return (
    <g>
      <Sleeves sk={sk} spec={spec} r={r} t={0.31} />
      <Cloth d={torsoPath(sk, { yBottom: hem, ease: fitEase })} fill={spec.fill} r={r} />
      {neckline(r)}
    </g>
  );
}

// ─── Bottoms ──────────────────────────────────────────────────────────────────

function hipBlock(sk, ease, waistY) {
  const top = waistY;
  const pts = [P(CX - halfWidthAt(sk, top) - ease, top)];
  for (let y = top + 10; y <= sk.Y.hip; y += 10) pts.push(P(CX - halfWidthAt(sk, y) - ease, y));
  pts.push(P(CX - sk.hw - ease, sk.Y.hip + 8));
  return polygon([...pts, P(CX, sk.Y.crotch + 4), ...pts.map((p) => P(2 * CX - p.x, p.y)).reverse()]);
}

export function Pants({ sk, spec, r, t = 1, ease = 2, flareEnd = 0, waistband = true, cuff = false }) {
  const waistY = sk.Y.waist - 4;
  const legs = sk.legs.map((leg) => limbPath(sliceLimb(leg, 0, t), ease, { flareEnd }));
  const wb = shade(spec.color, -0.16);
  return (
    <g>
      <Cloth d={hipBlock(sk, ease, waistY)} fill={spec.fill} r={r} />
      {legs.map((d, i) => (
        <Cloth key={i} d={d} fill={spec.fill} r={r} />
      ))}
      {waistband && <rect x={CX - halfWidthAt(sk, waistY) - ease} y={waistY} width={(halfWidthAt(sk, waistY) + ease) * 2} height={5} fill={wb} />}
      {cuff && sk.legs.map((leg, i) => <path key={`c${i}`} d={limbPath(sliceLimb(leg, t - 0.04, t), ease + 0.4)} fill={wb} />)}
    </g>
  );
}

export function Bottom({ sk, spec, r }) {
  const { sub } = spec;
  const line = shade(spec.color, isDark(spec.color) ? 0.25 : -0.25);
  const ripped = /ripped|distressed/i.test(spec.name || "");

  if (["skirt", "midi skirt"].includes(sub)) {
    const len = sub === "midi skirt" ? 388 : 312;
    const top = sk.Y.waist - 4;
    const wt = halfWidthAt(sk, top) + 1.5;
    const wb = sk.hw + (sub === "midi skirt" ? 26 : 13);
    const tulle = /tulle|net|layer/i.test(spec.name || "");
    const d = smoothClosed([P(CX - wt, top), P(CX - sk.hw - 3, sk.Y.hip), P(CX - wb, len), P(CX - wb * 0.5, len + 3), P(CX, len + 4), P(CX + wb * 0.5, len + 3), P(CX + wb, len), P(CX + sk.hw + 3, sk.Y.hip), P(CX + wt, top)]);
    return (
      <g>
        <Cloth d={d} fill={spec.fill} r={r} />
        {tulle && [0.35, 0.65].map((k) => <path key={k} d={`M${CX - wb * k - 6},${sk.Y.hip + 10} Q${CX - wb * k},${len - 30} ${CX - wb * k - 3},${len}`} stroke={shade(spec.color, -0.12)} strokeWidth="0.8" fill="none" />)}
        {tulle && [0.35, 0.65].map((k) => <path key={`r${k}`} d={`M${CX + wb * k + 6},${sk.Y.hip + 10} Q${CX + wb * k},${len - 30} ${CX + wb * k + 3},${len}`} stroke={shade(spec.color, -0.12)} strokeWidth="0.8" fill="none" />)}
        <rect x={CX - wt} y={top} width={wt * 2} height={5} rx={1} fill={shade(spec.color, -0.12)} />
      </g>
    );
  }

  const presets = {
    jeans: { ease: 1.8 },
    trousers: { ease: 2.3 },
    chinos: { ease: 2, t: 0.985 },
    joggers: { ease: 3.2, flareEnd: -1.5, cuff: true },
    "cargo pants": { ease: 3.6 },
    shorts: { ease: 3, t: 0.32 },
    leggings: { ease: 0.5, waistband: false },
    "wide-leg pants": { ease: 4, flareEnd: 9 },
    palazzo: { ease: 4.5, flareEnd: 11 },
    churidar: { ease: 0.7 },
  };
  const p = presets[sub] || presets.trousers;
  return (
    <g>
      <Pants sk={sk} spec={spec} r={r} {...p} />
      {(sub === "trousers" || sub === "chinos") &&
        sk.legs.map((leg, i) => <line key={i} x1={leg[0].x} y1={sk.Y.hip + 14} x2={leg[3].x} y2={sk.Y.ankle - 4} stroke={line} strokeWidth="0.5" opacity="0.5" />)}
      {sub === "jeans" && (
        <g stroke="#e0b25a" strokeWidth="0.55" fill="none" opacity="0.8">
          <path d={`M${CX - sk.ww + 2},${sk.Y.waist + 4} q6,10 14,10 M${CX + sk.ww - 2},${sk.Y.waist + 4} q-6,10 -14,10`} />
          <path d={`M${CX - 1},${sk.Y.waist + 1} L${CX - 1},${sk.Y.crotch - 6}`} />
        </g>
      )}
      {sub === "cargo pants" &&
        sk.legs.map((leg, i) => (
          <rect key={i} x={leg[1].x - 7 + (i ? 3 : -3)} y={278} width={14} height={18} rx={1.5} fill={shade(spec.color, -0.08)} stroke={line} strokeWidth="0.5" />
        ))}
      {sub === "joggers" && <path d={`M${CX - 2},${sk.Y.waist + 1} l-1,12 M${CX + 2},${sk.Y.waist + 1} l1,12`} stroke={shade(spec.color, 0.4)} strokeWidth="0.9" />}
      {ripped &&
        sk.legs.map((leg, i) => (
          <g key={i}>
            <path d={`M${leg[1].x - 6},${sk.Y.knee - 6} q6,-2 12,0 l-1,3 q-5,-1.5 -10,0 Z`} fill={r.skin} />
            <path d={`M${leg[1].x - 5},${sk.Y.knee + 12} q5,-1.5 9,0`} stroke="#f2f2f2" strokeWidth="0.9" fill="none" />
          </g>
        ))}
    </g>
  );
}

// ─── One-pieces ───────────────────────────────────────────────────────────────

function skirtPath(sk, { top, bottom, flare, ease = 2 }) {
  const wt = halfWidthAt(sk, top) + ease;
  const wh = sk.hw + ease + 2;
  const wb = wh + flare;
  return smoothClosed([P(CX - wt, top), P(CX - wh, sk.Y.hip), P(CX - wb, bottom - 4), P(CX - wb * 0.55, bottom + 2), P(CX, bottom + 3), P(CX + wb * 0.55, bottom + 2), P(CX + wb, bottom - 4), P(CX + wh, sk.Y.hip), P(CX + wt, top)]);
}

export function OnePiece({ sk, spec, r }) {
  const { sub } = spec;
  const border = spec.pattern === "embroidered" || spec.accent === "#c8a24a" ? "#d4af37" : spec.accent;

  if (["dress", "maxi dress", "bodycon dress"].includes(sub)) {
    const len = sub === "maxi dress" ? 432 : sub === "bodycon dress" ? 296 : 332;
    const flare = sub === "maxi dress" ? 40 : sub === "bodycon dress" ? 2 : 20;
    return (
      <g>
        <Sleeves sk={sk} spec={spec} r={r} t={sub === "maxi dress" ? 0.24 : 0.18} ease={3.4} flareEnd={2} />
        <Cloth d={skirtPath(sk, { top: sk.Y.waist - 4, bottom: len, flare, ease: sub === "bodycon dress" ? 0.6 : 2 })} fill={spec.fill} r={r} />
        <Cloth d={torsoPath(sk, { yBottom: sk.Y.waist + 2, ease: 1.2, neckW: 10 })} fill={spec.fill} r={r} />
        <path d={`M${CX - 10},100 Q${CX},122 ${CX + 10},100 Z`} fill={r.skin} />
        <rect x={CX - halfWidthAt(sk, sk.Y.waist) - 1.5} y={sk.Y.waist - 3} width={(halfWidthAt(sk, sk.Y.waist) + 1.5) * 2} height={4} fill={shade(spec.color, -0.14)} />
        {spec.pattern === "embroidered" && <path d={`M${CX - 9},101 Q${CX},124 ${CX + 9},101`} stroke="#d4af37" strokeWidth="1.6" fill="none" strokeDasharray="1.5 1.5" />}
      </g>
    );
  }

  if (sub === "jumpsuit" || sub === "co-ord set") {
    const coord = sub === "co-ord set";
    return (
      <g>
        <Pants sk={sk} spec={spec} r={r} ease={3.5} flareEnd={4} waistband={coord} />
        <Sleeves sk={sk} spec={spec} r={r} t={coord ? 0.3 : 0} ease={3} />
        <Cloth d={torsoPath(sk, { yBottom: coord ? sk.Y.waist + 4 : sk.Y.waist + 2, ease: coord ? 3 : 0, neckW: coord ? 8 : 10 })} fill={spec.fill} r={r} />
        {neckline(r, coord ? 7.5 : 10, coord ? 6 : 11)}
        {!coord && <rect x={CX - halfWidthAt(sk, sk.Y.waist) - 1} y={sk.Y.waist - 3} width={(halfWidthAt(sk, sk.Y.waist) + 1) * 2} height={5} fill={shade(spec.color, -0.2)} />}
      </g>
    );
  }

  if (sub === "saree") {
    const blouse = spec.accent && spec.accent !== spec.color ? spec.accent : shade(spec.color, -0.18);
    const top = sk.Y.waist - 6;
    const skirt = skirtPath(sk, { top, bottom: 440, flare: 12, ease: 1.2 });
    const pallu = polygon([P(CX + sk.sw - 11, 103), P(CX + sk.sw + 2, 110), P(CX - sk.ww + 12, 224), P(CX - sk.ww - 4, 206)]);
    return (
      <g>
        <Cloth d={skirt} fill={spec.fill} r={r} />
        {[-6, -2, 2, 6].map((x) => <line key={x} x1={CX + x} y1={236} x2={CX + x * 1.6} y2={438} stroke={shade(spec.color, -0.18)} strokeWidth="0.7" />)}
        <path d={`M${CX - sk.hw - 13},432 Q${CX},446 ${CX + sk.hw + 13},432`} stroke={border} strokeWidth="4" fill="none" />
        <Sleeves sk={sk} spec={{ ...spec, fill: blouse }} r={r} t={0.2} ease={2} />
        <Cloth d={torsoPath(sk, { yBottom: 176, ease: 1, neckW: 10 })} fill={blouse} r={r} />
        <path d={`M${CX - 10},100 Q${CX},120 ${CX + 10},100 Z`} fill={r.skin} />
        <Cloth d={pallu} fill={spec.fill} r={r} />
        <path d={`M${CX + sk.sw + 2},110 L${CX - sk.ww + 12},224`} stroke={border} strokeWidth="3" />
        <path d={`M${CX + sk.sw - 11},103 L${CX - sk.ww - 4},206`} stroke={border} strokeWidth="1.2" opacity="0.8" />
      </g>
    );
  }

  if (sub === "lehenga") {
    const blouse = spec.accent && spec.accent !== spec.color ? spec.accent : shade(spec.color, -0.15);
    return (
      <g>
        <Cloth d={skirtPath(sk, { top: sk.Y.waist - 4, bottom: 444, flare: 46, ease: 2 })} fill={spec.fill} r={r} />
        {[-30, -15, 0, 15, 30].map((x) => <line key={x} x1={CX + x * 0.3} y1={210} x2={CX + x * 1.6} y2={442} stroke={shade(spec.color, -0.16)} strokeWidth="0.7" />)}
        <path d={`M${CX - sk.hw - 46},436 Q${CX},452 ${CX + sk.hw + 46},436`} stroke="#d4af37" strokeWidth="5" fill="none" />
        <Sleeves sk={sk} spec={{ ...spec, fill: blouse }} r={r} t={0.3} ease={2} />
        <Cloth d={torsoPath(sk, { yBottom: 174, ease: 1, neckW: 10 })} fill={blouse} r={r} />
        <path d={`M${CX - 10},100 Q${CX},122 ${CX + 10},100 Z`} fill={r.skin} />
        <path d={polygon([P(CX + sk.sw - 6, 104), P(CX + sk.sw + 6, 112), P(CX - sk.ww + 6, 250), P(CX - sk.ww - 10, 236)])} fill={shade(spec.color, 0.25)} opacity="0.55" />
      </g>
    );
  }

  if (sub === "sherwani") {
    const pants = { ...spec, fill: "#efe7d6", color: "#efe7d6", sub: "churidar" };
    const trim = "#d4af37";
    return (
      <g>
        <Pants sk={sk} spec={pants} r={r} ease={1} waistband={false} />
        <Sleeves sk={sk} spec={spec} r={r} t={0.97} ease={2.8} cuff={trim} />
        <Cloth d={torsoPath(sk, { yBottom: 344, ease: 3.5, flare: 0.2, neckW: 6.5 })} fill={spec.fill} r={r} />
        <rect x={CX - 7} y={93} width={14} height={8} rx={2} fill={spec.color} stroke={trim} strokeWidth="0.8" />
        <line x1={CX} y1={101} x2={CX} y2={344} stroke={trim} strokeWidth="1" />
        {Array.from({ length: 8 }, (_, i) => <circle key={i} cx={CX + 2.5} cy={110 + i * 15} r={1.5} fill={trim} />)}
      </g>
    );
  }

  return <Top sk={sk} spec={{ ...spec, sub: "kurta" }} r={r} />;
}

// ─── Outerwear ────────────────────────────────────────────────────────────────

export function Outerwear({ sk, spec, r }) {
  const { sub } = spec;
  const dark = shade(spec.color, -0.22);
  const lapel = shade(spec.color, -0.1);
  const opening = (pts, fill = r.inner) => <path key="open" d={polygon(pts)} fill={fill} />;
  const hemOf = { blazer: 246, coat: 336, "trench coat": 342, cardigan: 252, raincoat: 330, "puffer jacket": 236, "bomber jacket": 230, "nehru jacket": 238, "leather jacket": 236, "denim jacket": 232, jacket: 238 };
  const hem = hemOf[sub] || 238;
  const flare = ["coat", "trench coat", "raincoat"].includes(sub) ? 0.14 : 0;
  const ease = sub === "puffer jacket" ? 7.5 : sub === "nehru jacket" ? 3 : 4.6;
  const body = torsoPath(sk, { yBottom: hem, ease, flare, neckW: sub === "nehru jacket" ? 7 : 10 });
  const sleeveT = sub === "nehru jacket" ? 0 : 0.98;

  const content = [];
  if (sleeveT) content.push(<Sleeves key="s" sk={sk} spec={spec} r={r} t={sleeveT} ease={ease} cuff={["bomber jacket", "puffer jacket"].includes(sub) ? ribColor(spec.color) : null} />);
  content.push(<Cloth key="b" d={body} fill={spec.fill} r={r} />);

  if (["blazer", "coat", "trench coat"].includes(sub)) {
    const vY = sub === "blazer" ? 184 : 196;
    content.push(opening([P(CX - 10, 99), P(CX, vY), P(CX + 10, 99)]));
    content.push(<path key="l" d={polygon([P(CX - 10, 99), P(CX - 17, 112), P(CX - 13, 120), P(CX - 16, 128), P(CX - 1.5, vY - 4)])} fill={lapel} stroke={dark} strokeWidth="0.5" />);
    content.push(<path key="r" d={polygon([P(CX + 10, 99), P(CX + 17, 112), P(CX + 13, 120), P(CX + 16, 128), P(CX + 1.5, vY - 4)])} fill={lapel} stroke={dark} strokeWidth="0.5" />);
    content.push(<path key="split" d={`M${CX},${vY} L${CX - 6},${hem + 3} M${CX},${vY} L${CX + 6},${hem + 3}`} stroke={dark} strokeWidth="0.8" />);
    content.push(<circle key="btn" cx={CX + 1} cy={vY + 6} r={1.8} fill={dark} />);
    if (sub !== "blazer") content.push(<circle key="btn2" cx={CX + 1} cy={vY + 30} r={1.8} fill={dark} />);
    content.push(<path key="pk" d={`M${CX - sk.ww - 2},214 h13 M${CX + sk.ww + 2},214 h-13`} stroke={dark} strokeWidth="0.9" />);
    if (sub === "trench coat") content.push(<rect key="belt" x={CX - halfWidthAt(sk, sk.Y.waist) - ease} y={sk.Y.waist - 3} width={(halfWidthAt(sk, sk.Y.waist) + ease) * 2} height={7} fill={shade(spec.color, -0.08)} stroke={dark} strokeWidth="0.5" />);
  } else if (["jacket", "denim jacket", "leather jacket", "cardigan"].includes(sub)) {
    const w = sub === "cardigan" ? 9 : 7.5;
    const vY = sub === "cardigan" ? 150 : 128;
    content.push(opening([P(CX - 9.5, 99), P(CX - w, vY), P(CX - w + 1, hem), P(CX + w - 1, hem), P(CX + w, vY), P(CX + 9.5, 99)]));
    if (sub === "denim jacket" || sub === "jacket") {
      content.push(<path key="col" d={`M${CX - 9.5},98 L${CX - 16},104 L${CX - 9},118 Z M${CX + 9.5},98 L${CX + 16},104 L${CX + 9},118 Z`} fill={lapel} stroke={dark} strokeWidth="0.5" />);
      if (sub === "denim jacket") content.push(<path key="pk" d={`M${CX - 26},134 h13 v10 h-13 Z M${CX + 13},134 h13 v10 h-13 Z`} fill="none" stroke="#e0b25a" strokeWidth="0.6" />);
    }
    if (sub === "leather jacket") {
      content.push(<path key="lap" d={polygon([P(CX - 9.5, 99), P(CX - 20, 112), P(CX - 12, 126), P(CX - w, vY)])} fill={lapel} stroke={dark} strokeWidth="0.5" />);
      content.push(<path key="lap2" d={polygon([P(CX + 9.5, 99), P(CX + 20, 112), P(CX + 12, 126), P(CX + w, vY)])} fill={lapel} stroke={dark} strokeWidth="0.5" />);
      content.push(<path key="zip" d={`M${CX - 22},150 l9,40`} stroke="#c0c4cc" strokeWidth="1" />);
      content.push(<path key="sheen" d={`M${CX - sk.sw + 2},140 q2,30 0,60`} stroke="#ffffff" strokeWidth="2" opacity="0.12" fill="none" />);
    }
    if (sub === "cardigan") content.push(...[160, 182, 204, 226].map((y) => <circle key={y} cx={CX - w - 2} cy={y} r={1.4} fill={dark} />));
  } else if (["bomber jacket", "puffer jacket", "raincoat", "nehru jacket"].includes(sub)) {
    const rib = ribColor(spec.color);
    content.push(<line key="zip" x1={CX} y1={100} x2={CX} y2={hem} stroke={dark} strokeWidth="1" />);
    if (sub === "bomber jacket" || sub === "puffer jacket") {
      const hx = halfWidthAt(sk, hem - 6) + ease;
      content.push(<rect key="hem" x={CX - hx} y={hem - 7} width={hx * 2} height={7} rx={2} fill={rib} />);
      content.push(<path key="col" d={`M${CX - 11},${sub === "puffer jacket" ? 90 : 98} Q${CX},${sub === "puffer jacket" ? 86 : 96} ${CX + 11},${sub === "puffer jacket" ? 90 : 98} L${CX + 10},104 Q${CX},102 ${CX - 10},104 Z`} fill={rib} />);
    }
    if (sub === "puffer jacket") content.push(...[134, 158, 182, 206].map((y) => <path key={y} d={`M${CX - halfWidthAt(sk, y) - ease + 1},${y} Q${CX},${y + 3} ${CX + halfWidthAt(sk, y) + ease - 1},${y}`} stroke={dark} strokeWidth="0.8" fill="none" />));
    if (sub === "nehru jacket") {
      content.push(<rect key="col" x={CX - 7.5} y={94} width={15} height={7} rx={2} fill={spec.color} stroke={dark} strokeWidth="0.6" />);
      content.push(...[112, 130, 148, 166, 184, 202].map((y) => <circle key={y} cx={CX + 2.5} cy={y} r={1.4} fill="#d4af37" />));
      content.push(<path key="pk" d={`M${CX - 24},136 h11 M${CX + 13},206 h11 M${CX - 24},206 h11`} stroke={dark} strokeWidth="0.9" />);
    }
    if (sub === "raincoat") content.push(...[130, 165, 200, 235].map((y) => <circle key={y} cx={CX + 3} cy={y} r={1.5} fill={dark} />));
  }
  return <g>{content}</g>;
}

// ─── Footwear ─────────────────────────────────────────────────────────────────

const FOOT_SUBS_OPEN = new Set(["sandals", "kolhapuris", "heels", "flats", "juttis"]);

export function Feet({ sk, skin }) {
  return (
    <g>
      {sk.legs.map((leg, i) => (
        <ellipse key={i} cx={leg[3].x + (i ? 1 : -1)} cy={sk.Y.ankle + 12} rx={6.8} ry={10} fill={skin} />
      ))}
    </g>
  );
}

export function Shoes({ sk, spec, r }) {
  const { sub } = spec;
  const base = spec.color;
  const sole = sub === "sneakers" || sub === "sports shoes" ? (spec.accent && spec.accent !== base ? spec.accent : "#f1f1ef") : shade(base, -0.35);
  return (
    <g>
      {FOOT_SUBS_OPEN.has(sub) && <Feet sk={sk} skin={r.skin} />}
      {sk.legs.map((leg, i) => {
        const x = leg[3].x + (i ? 1 : -1);
        const y = sk.Y.ankle;
        if (sub === "boots")
          return (
            <g key={i}>
              <path d={`M${x - 8.5},${y - 30} L${x + 8.5},${y - 30} L${x + 9},${y + 4} Q${x + 11},${y + 17} ${x + 10},${y + 20} L${x - 10},${y + 20} Q${x - 11},${y + 17} ${x - 9},${y + 4} Z`} fill={base} />
              <rect x={x - 10.5} y={y + 18} width={21} height={4.5} rx={1.5} fill={sole} />
              <path d={`M${x - 3},${y - 24} l6,3 M${x - 3},${y - 16} l6,3 M${x - 3},${y - 8} l6,3`} stroke={shade(base, 0.35)} strokeWidth="0.9" />
            </g>
          );
        if (sub === "sandals" || sub === "kolhapuris")
          return (
            <g key={i}>
              <rect x={x - 8} y={y + 19} width={16} height={3.5} rx={1.5} fill={shade(base, -0.2)} />
              <path d={`M${x - 6.5},${y + 9} Q${x},${y + 13} ${x + 6.5},${y + 9}`} stroke={base} strokeWidth="3.2" fill="none" />
              <path d={`M${x - 5.5},${y + 15} Q${x},${y + 18.5} ${x + 5.5},${y + 15}`} stroke={base} strokeWidth="2.6" fill="none" />
            </g>
          );
        if (sub === "heels" || sub === "flats" || sub === "juttis") {
          const pointed = sub !== "flats";
          return (
            <g key={i}>
              <path d={`M${x - 7},${y + 10} Q${x},${y + 7} ${x + 7},${y + 10} L${x + 6},${y + 19} Q${x},${y + (pointed ? 28 : 23)} ${x - 6},${y + 19} Z`} fill={spec.fill} />
              {sub === "heels" && <path d={`M${x - 6},${y + 1} Q${x},${y + 4} ${x + 6},${y + 1}`} stroke={base} strokeWidth="1.6" fill="none" />}
              {sub === "juttis" && [-3, 0, 3].map((dx) => <circle key={dx} cx={x + dx} cy={y + 15} r={0.9} fill="#fff3c4" />)}
            </g>
          );
        }
        const formal = sub === "formal shoes" || sub === "loafers";
        return (
          <g key={i}>
            <path d={`M${x - 8.5},${y + 4} Q${x - 10},${y + 16} ${x - 10},${y + 18} L${x + 10},${y + 18} Q${x + 10},${y + 16} ${x + 8.5},${y + 4} Q${x},${y - 1} ${x - 8.5},${y + 4} Z`} fill={spec.fill} />
            <rect x={x - 10.5} y={y + 17} width={21} height={formal ? 3 : 5} rx={2} fill={sole} />
            {!formal && <path d={`M${x - 3.5},${y + 5} l7,2 M${x - 3.5},${y + 8.5} l7,2 M${x - 3.5},${y + 12} l7,2`} stroke={shade(base, isDark(base) ? 0.5 : -0.3)} strokeWidth="0.9" />}
            {formal && <ellipse cx={x - 3} cy={y + 12} rx={3} ry={1.6} fill="#ffffff" opacity="0.28" />}
            {sub === "loafers" && <path d={`M${x - 6},${y + 8} Q${x},${y + 11} ${x + 6},${y + 8}`} stroke={shade(base, -0.4)} strokeWidth="1.2" fill="none" />}
            {sub === "sports shoes" && <path d={`M${x - 7},${y + 14} q8,-2 13,-7`} stroke={spec.accent || "#22d3ee"} strokeWidth="1.6" fill="none" />}
          </g>
        );
      })}
    </g>
  );
}

// ─── Watch & accessories ──────────────────────────────────────────────────────

const METAL_HEX = { silver: "#c9ccd3", gold: "#d4af37", "rose gold": "#d29a86", black: "#25252b", gunmetal: "#53575f" };

export function Watch({ sk, item, strapHex }) {
  const arm = sk.arms[1];
  const band = sliceLimb(arm, 0.9, 0.955);
  const mid = band[Math.floor(band.length / 2)] || band[0];
  const meta = item.watch || {};
  const metal = METAL_HEX[meta.metal] || METAL_HEX.silver;
  const smart = item.category?.sub === "smartwatch" || item.category?.sub === "digital watch";
  return (
    <g>
      <path d={limbPath(band, 1)} fill={strapHex} />
      {smart ? (
        <g>
          <rect x={mid.x - 4.6} y={mid.y - 5.5} width={9.2} height={11} rx={2.8} fill="#141418" stroke={metal} strokeWidth="0.9" />
          <rect x={mid.x - 3} y={mid.y - 3.6} width={6} height={7.2} rx={1.6} fill="#1e3a5f" />
          <path d={`M${mid.x - 1.8},${mid.y} h3.6`} stroke="#7dd3fc" strokeWidth="0.8" />
        </g>
      ) : (
        <g>
          <circle cx={mid.x} cy={mid.y} r={4.8} fill={metal} />
          <circle cx={mid.x} cy={mid.y} r={3.6} fill={meta.metal === "black" ? "#2a2a30" : "#f7f5ef"} />
          <path d={`M${mid.x},${mid.y} L${mid.x},${mid.y - 2.6} M${mid.x},${mid.y} L${mid.x + 1.8},${mid.y + 0.8}`} stroke={meta.metal === "black" ? "#e5e5e5" : "#222"} strokeWidth="0.6" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

export function Accessory({ sk, item, hex, g, layer }) {
  const sub = item.category?.sub;
  const dark = shade(hex, -0.3);
  if (layer === "face") {
    if (sub === "sunglasses") {
      const round = /round/i.test(item.name || "");
      return round ? (
        <g>
          <circle cx={CX - 8} cy={64} r={5.6} fill="#1d1d24" stroke={hex} strokeWidth="1" opacity="0.94" />
          <circle cx={CX + 8} cy={64} r={5.6} fill="#1d1d24" stroke={hex} strokeWidth="1" opacity="0.94" />
          <path d={`M${CX - 2.5},63 Q${CX},61.6 ${CX + 2.5},63`} stroke={hex} strokeWidth="1" fill="none" />
        </g>
      ) : (
        <g>
          <path d={`M${CX - 15},59.5 L${CX - 2},59.5 L${CX - 3},67 Q${CX - 8},70 ${CX - 13},67 Z M${CX + 15},59.5 L${CX + 2},59.5 L${CX + 3},67 Q${CX + 8},70 ${CX + 13},67 Z`} fill="#16161c" stroke={hex} strokeWidth="0.9" />
          <path d={`M${CX - 2},61 h4`} stroke={hex} strokeWidth="1.2" />
        </g>
      );
    }
    if (sub === "earrings") return <g>{[-1, 1].map((s) => <circle key={s} cx={CX + s * (g.cw + 0.4)} cy={75} r={1.8} fill={hex} />)}</g>;
    if (sub === "cap")
      return (
        <g>
          <path d={`M${CX - g.fw - 3},48 C${CX - g.fw - 3},28 ${CX + g.fw + 3},28 ${CX + g.fw + 3},48 Z`} fill={hex} />
          <path d={`M${CX - g.fw - 5},48 Q${CX},41 ${CX + g.fw + 5},48 Q${CX},54 ${CX - g.fw - 5},48 Z`} fill={dark} />
          <circle cx={CX} cy={30.5} r={1.4} fill={dark} />
        </g>
      );
    return null;
  }
  if (layer === "body") {
    const lh = sk.arms[0][2];
    const rh = sk.arms[1][2];
    switch (sub) {
      case "handbag":
        return (
          <g>
            <path d={`M${lh.x - 6},${lh.y + 22} Q${lh.x},${lh.y + 6} ${lh.x + 6},${lh.y + 22}`} stroke={dark} strokeWidth="1.8" fill="none" />
            <rect x={lh.x - 12} y={lh.y + 21} width={24} height={20} rx={4} fill={hex} />
            <rect x={lh.x - 12} y={lh.y + 21} width={24} height={7} rx={3} fill={dark} opacity="0.35" />
            <circle cx={lh.x} cy={lh.y + 28} r={1.4} fill="#d4af37" />
          </g>
        );
      case "tote bag":
        return (
          <g>
            <path d={`M${CX + sk.sw - 9},108 L${rh.x + 2},${222}`} stroke={dark} strokeWidth="2.2" />
            <rect x={rh.x - 10} y={218} width={22} height={28} rx={3} fill={hex} />
          </g>
        );
      case "backpack":
        return (
          <g>
            {[-1, 1].map((s) => <path key={s} d={`M${CX + s * 15},104 Q${CX + s * 20},150 ${CX + s * 19},200`} stroke={hex} strokeWidth="5" fill="none" strokeLinecap="round" />)}
            <path d={`M${CX - 19},150 h38`} stroke={dark} strokeWidth="2" />
          </g>
        );
      case "scarf":
        return (
          <g>
            <path d={`M${CX - 13},98 Q${CX},112 ${CX + 13},98 L${CX + 14},106 Q${CX},120 ${CX - 14},106 Z`} fill={hex} />
            <path d={polygon([P(CX + 4, 110), P(CX + 12, 108), P(CX + 14, 172), P(CX + 5, 174)])} fill={shade(hex, -0.08)} />
          </g>
        );
      case "tie":
        return (
          <g>
            <path d={polygon([P(CX - 3, 104), P(CX + 3, 104), P(CX + 2, 111), P(CX - 2, 111)])} fill={dark} />
            <path d={polygon([P(CX - 2, 111), P(CX + 2, 111), P(CX + 5, 178), P(CX, 186), P(CX - 5, 178)])} fill={hex} />
          </g>
        );
      case "necklace":
        return (
          <g>
            <path d={`M${CX - 9},101 Q${CX},124 ${CX + 9},101`} stroke={hex} strokeWidth="0.9" fill="none" />
            <circle cx={CX} cy={113} r={2} fill={hex} />
          </g>
        );
      case "bracelet":
        return <path d={limbPath(sliceLimb(sk.arms[0], 0.92, 0.96), 0.9)} fill={hex} />;
      case "belt":
        return null;
      default:
        return null;
    }
  }
  return null;
}

export function Belt({ sk, hex }) {
  const y = sk.Y.waist - 4;
  const w = halfWidthAt(sk, y) + 2.6;
  return (
    <g>
      <rect x={CX - w} y={y} width={w * 2} height={5.5} fill={hex} />
      <rect x={CX - 4} y={y - 0.5} width={8} height={6.5} rx={1} fill="none" stroke="#c9ccd3" strokeWidth="1.2" />
    </g>
  );
}
