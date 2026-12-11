import { useId } from "react";
import { colorHex, isDark, shade } from "@shared/colors.js";
import { perfumeById } from "@shared/perfumes.js";

const hashOf = (s) => [...String(s || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

function Strap({ kind, color, top }) {
  const y = top ? 2 : 68;
  const h = 30;
  const dark = shade(color, -0.3);
  const light = shade(color, 0.25);
  const x = kind === "metal" ? 37 : 38.5;
  const w = kind === "metal" ? 26 : 23;
  if (kind === "metal") {
    return (
      <g>
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i}>
            <rect x={x} y={y + i * 6} width={w * 0.3} height={5.4} rx={1} fill={color} />
            <rect x={x + w * 0.32} y={y + i * 6} width={w * 0.36} height={5.4} rx={1} fill={light} />
            <rect x={x + w * 0.7} y={y + i * 6} width={w * 0.3} height={5.4} rx={1} fill={color} />
          </g>
        ))}
      </g>
    );
  }
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={kind === "silicone" || kind === "rubber" ? 7 : 3} fill={color} />
      {kind === "leather" && <rect x={x + 1.6} y={y + 1.6} width={w - 3.2} height={h - 3.2} rx={2} fill="none" stroke={light} strokeWidth="0.6" strokeDasharray="1.4 1.2" opacity="0.8" />}
      {kind === "fabric" && (
        <>
          <rect x={x + w * 0.38} y={y} width={w * 0.1} height={h} fill={light} opacity="0.85" />
          <rect x={x + w * 0.52} y={y} width={w * 0.1} height={h} fill={dark} opacity="0.6" />
        </>
      )}
      {kind === "rubber" && [0.25, 0.45, 0.65].map((f) => <rect key={f} x={x + 3} y={y + h * f} width={w - 6} height={1.4} rx={0.7} fill={dark} opacity="0.6" />)}
      {(kind === "silicone" || kind === "leather") && !top && [0.35, 0.55, 0.75].map((f) => <circle key={f} cx={50} cy={y + h * f} r={1.1} fill={dark} />)}
    </g>
  );
}

function Hands({ color, seconds = "#e0493b", cx = 50, cy = 50, len = 15 }) {
  return (
    <g strokeLinecap="round">
      <path d={`M${cx} ${cy} L${cx - len * 0.42} ${cy - len * 0.55}`} stroke={color} strokeWidth="2" />
      <path d={`M${cx} ${cy} L${cx + len * 0.5} ${cy - len * 0.85}`} stroke={color} strokeWidth="1.4" />
      {seconds && <path d={`M${cx} ${cy + 4} L${cx + len * 0.15} ${cy - len}`} stroke={seconds} strokeWidth="0.6" />}
      <circle cx={cx} cy={cy} r="1.5" fill={color} />
    </g>
  );
}

/** Distinct product drawings per watch type, case metal, strap and dial. */
export function WatchArt({ item }) {
  const sub = item.category?.sub || "dress watch";
  const metal = colorHex(item.watch?.metal || "silver");
  const strapKind = item.watch?.strap || "leather";
  const strap = strapKind === "metal" ? colorHex(item.watch?.metal || "silver") : item.watch?.strapHex || colorHex(item.watch?.strapColor || "brown");
  const dial = colorHex(item.watch?.dial || (sub === "smartwatch" || sub === "digital watch" ? "black" : "white"));
  const ink = isDark(dial) ? "#eef0f4" : "#1c1d22";
  const bezel = shade(metal, -0.25);
  const gid = useId().replace(/[^a-z0-9]/gi, "");
  const sheen = (
    <defs>
      <radialGradient id={`m${gid}`} cx="35%" cy="30%" r="80%">
        <stop offset="0" stopColor={shade(metal, 0.45)} />
        <stop offset="0.55" stopColor={metal} />
        <stop offset="1" stopColor={shade(metal, -0.35)} />
      </radialGradient>
      <radialGradient id={`d${gid}`} cx="40%" cy="35%" r="75%">
        <stop offset="0" stopColor={shade(dial, 0.12)} />
        <stop offset="1" stopColor={shade(dial, -0.15)} />
      </radialGradient>
    </defs>
  );
  const M = `url(#m${gid})`;
  const D = `url(#d${gid})`;

  if (sub === "smartwatch" || sub === "digital watch") {
    const digital = sub === "digital watch";
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {sheen}
        <Strap kind={strapKind === "metal" ? "metal" : strapKind} color={strap} top />
        <Strap kind={strapKind === "metal" ? "metal" : strapKind} color={strap} />
        {digital ? (
          <>
            <rect x="26" y="30" width="48" height="40" rx="6" fill={M} />
            <rect x="31" y="35" width="38" height="30" rx="3" fill="#1a1c20" />
            <rect x="34" y="40" width="32" height="16" rx="1.5" fill="#a9b8a0" />
            <text x="50" y="52.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#22281f" fontFamily="ui-monospace, monospace">
              10:09
            </text>
            <text x="50" y="62" textAnchor="middle" fontSize="3.6" fill="#c9cdd4" fontFamily="system-ui" letterSpacing="0.6">
              ALARM CHRONO
            </text>
            {[36, 62].map((y) => (
              <g key={y}>
                <rect x="22.5" y={y - 2} width="4" height="5" rx="1" fill={bezel} />
                <rect x="73.5" y={y - 2} width="4" height="5" rx="1" fill={bezel} />
              </g>
            ))}
          </>
        ) : (
          <>
            <rect x="29" y="27" width="42" height="48" rx="12" fill={M} />
            <rect x="32" y="30" width="36" height="42" rx="9.5" fill="#07080b" />
            <text x="50" y="47" textAnchor="middle" fontSize="10" fontWeight="600" fill="#f4f6fa" fontFamily="system-ui">
              10:09
            </text>
            {[
              [40, 60, "#ff4f7b"],
              [50, 60, "#9dfb63"],
              [60, 60, "#4fd8ff"],
            ].map(([cx, cy, c]) => (
              <circle key={c} cx={cx} cy={cy} r="3.6" fill="none" stroke={c} strokeWidth="1.6" strokeDasharray="16 7" />
            ))}
            <rect x="70.5" y="40" width="3" height="8" rx="1.5" fill={bezel} />
            <rect x="70.5" y="52" width="2.4" height="6" rx="1.2" fill={bezel} />
          </>
        )}
      </svg>
    );
  }

  const r = sub === "diver watch" ? 25 : sub === "chronograph" ? 24 : sub === "field watch" ? 22.5 : 21;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      {sheen}
      <Strap kind={strapKind} color={strap} top />
      <Strap kind={strapKind} color={strap} />
      {sub === "chronograph" && (
        <>
          <rect x="70" y="35" width="5" height="5" rx="1.2" fill={bezel} transform="rotate(-30 72 37)" />
          <rect x="70" y="60" width="5" height="5" rx="1.2" fill={bezel} transform="rotate(30 72 62)" />
        </>
      )}
      <rect x={50 + r - 1} y="46.5" width={sub === "diver watch" ? 6 : 4.5} height="7" rx="1.4" fill={bezel} />
      <circle cx="50" cy="50" r={r} fill={M} />
      {sub === "diver watch" ? (
        <>
          <circle cx="50" cy="50" r={r - 2.5} fill={item.watch?.metal === "gold" ? "#1d2b4f" : "#14161b"} />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            return i === 0 ? (
              <path key={i} d="M50 27.6 L47.6 31.6 L52.4 31.6 Z" fill="#f2f2f2" />
            ) : (
              <circle key={i} cx={50 + Math.sin(a) * (r - 4.3)} cy={50 - Math.cos(a) * (r - 4.3)} r={i % 3 ? 0.7 : 1.1} fill="#f2f2f2" />
            );
          })}
          <circle cx="50" cy="50" r={r - 6.5} fill={D} />
        </>
      ) : sub === "chronograph" ? (
        <>
          <circle cx="50" cy="50" r={r - 2} fill={bezel} />
          {Array.from({ length: 30 }, (_, i) => {
            const a = (i * Math.PI) / 15;
            return <path key={i} d={`M${50 + Math.sin(a) * (r - 2.5)} ${50 - Math.cos(a) * (r - 2.5)} L${50 + Math.sin(a) * (r - 4.5)} ${50 - Math.cos(a) * (r - 4.5)}`} stroke="#e9e9ee" strokeWidth="0.5" />;
          })}
          <circle cx="50" cy="50" r={r - 5} fill={D} />
        </>
      ) : (
        <circle cx="50" cy="50" r={r - 2} fill={D} />
      )}

      {sub === "chronograph" &&
        [
          [41, 50],
          [59, 50],
          [50, 58.5],
        ].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="4.4" fill={shade(dial, isDark(dial) ? 0.12 : -0.08)} stroke={ink} strokeOpacity="0.35" strokeWidth="0.5" />
            <path d={`M${cx} ${cy} L${cx + 1.5} ${cy - 3.2}`} stroke={ink} strokeWidth="0.6" />
          </g>
        ))}

      {sub === "field watch" &&
        [
          ["12", 50, 36.5],
          ["3", 63.5, 51.6],
          ["6", 50, 66.4],
          ["9", 36.5, 51.6],
        ].map(([n, x, y]) => (
          <text key={n} x={x} y={y} textAnchor="middle" fontSize="5.2" fontWeight="700" fill={ink} fontFamily="system-ui">
            {n}
          </text>
        ))}
      {sub === "field watch" &&
        Array.from({ length: 60 }, (_, i) => {
          const a = (i * Math.PI) / 30;
          return i % 15 ? <circle key={i} cx={50 + Math.sin(a) * 18.4} cy={50 - Math.cos(a) * 18.4} r={i % 5 ? 0.25 : 0.55} fill={ink} /> : null;
        })}

      {sub === "dress watch" &&
        Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          return (
            <path
              key={i}
              d={`M${50 + Math.sin(a) * 16.5} ${50 - Math.cos(a) * 16.5} L${50 + Math.sin(a) * (i % 3 ? 14.6 : 13.2)} ${50 - Math.cos(a) * (i % 3 ? 14.6 : 13.2)}`}
              stroke={metal}
              strokeWidth={i % 3 ? 0.8 : 1.4}
            />
          );
        })}
      {sub === "dress watch" && <circle cx="50" cy="59" r="3.6" fill="none" stroke={ink} strokeOpacity="0.3" strokeWidth="0.5" />}
      {sub === "diver watch" &&
        Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          return <circle key={i} cx={50 + Math.sin(a) * 13.2} cy={50 - Math.cos(a) * 13.2} r={i % 3 ? 1.1 : 1.6} fill="#f4f1e6" stroke={metal} strokeWidth="0.4" />;
        })}
      <Hands color={sub === "dress watch" ? metal : ink} seconds={sub === "dress watch" ? null : "#e0493b"} len={r - 7} />
      <ellipse cx="44" cy="40" rx={r * 0.5} ry={r * 0.22} fill="#ffffff" opacity="0.08" transform="rotate(-25 44 40)" />
    </svg>
  );
}

const PERFUME_TINT = {
  fresh: "#bfe8e3", citrus: "#f6d77a", aquatic: "#8fcbea", aromatic: "#b9cf9a", fruity: "#f2a7a0", floral: "#f0b6cf",
  musky: "#e5d6cf", woody: "#b88a5c", spicy: "#c9683f", leather: "#7a5038", oriental: "#8c3b2a", gourmand: "#b07a4a",
};

const BOTTLES = ["block", "flask", "tall", "gem", "round", "arch"];

/** Perfume bottle drawing: the shape follows the fragrance (so two perfumes rarely look the same), tinted by its scent family. */
export function PerfumeArt({ item }) {
  const sub = item.category?.sub;
  const known = item.perfume?.catalogId ? perfumeById(item.perfume.catalogId) : null;
  const brand = (item.perfume?.brand || known?.brand || item.brand || "").toUpperCase();
  const label = item.perfume?.label || known?.name || "";
  const liquid = PERFUME_TINT[item.perfume?.family] || colorHex(item.color?.[0] || "gold");
  const glass = item.color?.[0] && isDark(colorHex(item.color[0])) ? colorHex(item.color[0]) : null;
  const cap = item.color?.[1] ? colorHex(item.color[1]) : glass ? "#1a1a1f" : "#2b2b33";
  const gid = useId().replace(/[^a-z0-9]/gi, "");
  const shape = BOTTLES[hashOf(brand + label + item._id) % BOTTLES.length];
  const brandText = brand.length > 12 ? brand.split(" ")[0] : brand;
  const defs = (
    <defs>
      <linearGradient id={`g${gid}`} x1="0" x2="1">
        <stop offset="0" stopColor={glass || liquid} stopOpacity={glass ? 1 : 0.75} />
        <stop offset="0.5" stopColor={glass ? shade(glass, 0.18) : shade(liquid, 0.3)} stopOpacity={glass ? 1 : 0.9} />
        <stop offset="1" stopColor={glass ? shade(glass, -0.2) : shade(liquid, -0.15)} stopOpacity={glass ? 1 : 0.8} />
      </linearGradient>
    </defs>
  );
  const fill = `url(#g${gid})`;
  const textFill = glass ? "#e9e2cf" : "#26262c";

  if (sub === "deodorant") {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {defs}
        <rect x="36" y="8" width="28" height="14" rx="4" fill={cap} />
        <rect x="33" y="20" width="34" height="74" rx="8" fill={fill} />
        <rect x="36" y="44" width="28" height="22" rx="2" fill="#ffffff" fillOpacity="0.2" />
        <text x="50" y="57" textAnchor="middle" fontSize="6" fontWeight="700" fill={textFill} fontFamily="system-ui" letterSpacing="0.5">
          {brandText || "DEO"}
        </text>
        <rect x="37" y="24" width="4" height="64" rx="2" fill="#ffffff" opacity="0.25" />
      </svg>
    );
  }
  if (sub === "attar") {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {defs}
        <path d="M50 6 L54 30 L46 30 Z" fill="#c8a24a" />
        <rect x="45" y="28" width="10" height="8" rx="2" fill="#c8a24a" />
        <path d="M50 34 C30 46 30 84 50 90 C70 84 70 46 50 34 Z" fill={fill} />
        {[44, 56, 68, 80].map((y) => (
          <path key={y} d={`M${36 + (y - 44) * 0.05} ${y} Q50 ${y + 3} ${64 - (y - 44) * 0.05} ${y}`} stroke="#ffffff" strokeOpacity="0.35" fill="none" />
        ))}
      </svg>
    );
  }
  if (sub === "body mist") {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full">
        {defs}
        <rect x="41" y="6" width="18" height="14" rx="3" fill={cap} />
        <rect x="35" y="19" width="30" height="76" rx="6" fill={fill} />
        <rect x="38" y="46" width="24" height="26" rx="2" fill="#ffffff" fillOpacity="0.7" />
        <text x="50" y="57" textAnchor="middle" fontSize="4.2" fontWeight="700" fill="#26262c" fontFamily="system-ui">
          {brandText.slice(0, 12)}
        </text>
        <text x="50" y="64" textAnchor="middle" fontSize="3.4" fill="#26262c" fontFamily="system-ui">
          {label.slice(0, 16)}
        </text>
      </svg>
    );
  }

  const body = {
    block: <rect x="25" y="30" width="50" height="60" rx="5" fill={fill} />,
    flask: <path d="M28 34 Q24 34 24 44 L24 82 Q24 92 34 92 L66 92 Q76 92 76 82 L76 44 Q76 34 72 34 Z" fill={fill} />,
    tall: <rect x="33" y="26" width="34" height="66" rx="3" fill={fill} />,
    gem: <path d="M50 28 L76 44 L70 86 L30 86 L24 44 Z" fill={fill} />,
    round: <circle cx="50" cy="62" r="28" fill={fill} />,
    arch: <path d="M26 92 L26 52 Q26 30 50 30 Q74 30 74 52 L74 92 Z" fill={fill} />,
  }[shape];
  const capEl = {
    block: <rect x="38" y="12" width="24" height="18" rx="2" fill={cap} />,
    flask: <rect x="42" y="16" width="16" height="18" rx="7" fill={cap} />,
    tall: <rect x="38" y="10" width="24" height="16" rx="1" fill={cap} />,
    gem: <path d="M50 8 L60 18 L50 28 L40 18 Z" fill={cap} />,
    round: <circle cx="50" cy="26" r="9" fill={cap} />,
    arch: <rect x="41" y="14" width="18" height="16" rx="4" fill={cap} />,
  }[shape];
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      {defs}
      {capEl}
      {body}
      <rect x={shape === "tall" ? 37 : 32} y={shape === "round" ? 56 : 58} width={shape === "tall" ? 26 : 36} height="13" rx="1.5" fill={glass ? "#000000" : "#ffffff"} fillOpacity={glass ? 0.25 : 0.72} />
      <text x="50" y={shape === "round" ? 62.4 : 64.4} textAnchor="middle" fontSize={brandText.length > 8 ? 3.8 : 5} fontWeight="700" fill={textFill} fontFamily="Georgia, serif" letterSpacing="0.6">
        {brandText || "EAU DE"}
      </text>
      <text x="50" y={shape === "round" ? 67 : 69} textAnchor="middle" fontSize="2.8" fill={textFill} fontFamily="system-ui" opacity="0.85">
        {(label || (sub === "eau de toilette" ? "TOILETTE" : sub === "cologne" ? "COLOGNE" : "PARFUM")).slice(0, 22)}
      </text>
      <rect x={shape === "tall" ? 36 : 29} y="36" width="4" height="44" rx="2" fill="#ffffff" opacity="0.22" />
    </svg>
  );
}

export function AccessoryArt({ item }) {
  const hex = colorHex(item.color?.[0] || "black");
  const sub = item.category?.sub || "";
  const dark = shade(hex, -0.3);
  let art;
  if (sub === "sunglasses") {
    art = (
      <g>
        <path d="M14 42 h30 v10 a12 12 0 0 1 -12 12 h-6 a12 12 0 0 1 -12 -12 Z" fill={dark} />
        <path d="M56 42 h30 v10 a12 12 0 0 1 -12 12 h-6 a12 12 0 0 1 -12 -12 Z" fill={dark} />
        <path d="M44 46 q6 -5 12 0" stroke={hex} strokeWidth="3" fill="none" />
        <rect x="12" y="40" width="76" height="4" rx="2" fill={hex} />
      </g>
    );
  } else if (sub === "belt") {
    art = (
      <g>
        <rect x="6" y="44" width="88" height="12" rx="3" fill={hex} />
        <rect x="36" y="40" width="20" height="20" rx="3" fill="none" stroke="#c8a24a" strokeWidth="3" />
        <rect x="44" y="48" width="14" height="4" fill="#c8a24a" />
      </g>
    );
  } else if (sub === "cap") {
    art = (
      <g>
        <path d="M22 62 C22 34 78 34 78 62 Z" fill={hex} />
        <path d="M60 60 C76 58 92 62 94 68 L60 68 Z" fill={dark} />
        <circle cx="50" cy="38" r="3" fill={dark} />
      </g>
    );
  } else if (sub === "tie") {
    art = <path d="M44 12 h12 l-2 10 l8 50 l-12 16 l-12 -16 l8 -50 Z" fill={hex} />;
  } else if (/bag|backpack/.test(sub)) {
    art = (
      <g>
        <path d="M36 36 C36 18 64 18 64 36" stroke={dark} strokeWidth="4" fill="none" />
        <rect x="20" y="34" width="60" height="50" rx={sub === "backpack" ? 14 : 6} fill={hex} />
        <rect x="20" y="34" width="60" height="12" rx="6" fill={dark} opacity="0.35" />
        <rect x="46" y="44" width="8" height="6" rx="1.5" fill="#c8a24a" />
      </g>
    );
  } else if (sub === "scarf") {
    art = <path d="M26 20 C40 34 60 34 74 20 L70 34 C58 44 42 44 30 34 Z M40 38 L34 86 L46 86 L50 42 Z" fill={hex} />;
  } else {
    art = (
      <g fill="none" stroke={sub === "necklace" || sub === "earrings" ? "#c8a24a" : hex} strokeWidth="4">
        <circle cx="50" cy="50" r="24" />
        <circle cx="50" cy="76" r="5" fill={hex} />
      </g>
    );
  }
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      {art}
    </svg>
  );
}
