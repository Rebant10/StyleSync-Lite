import { useMemo, useState } from "react";
import { Check, Ruler } from "lucide-react";
import {
  BEARD_FADES, BEARD_STYLES, beardFade, FACE_SHAPES, FACE_SHAPE_IDS, HAIR_COLORS, HAIR_FADES, HAIR_STYLES, hairFade, lengthFit, lengthFor, rangeLabel, SKIN_TONES,
} from "@shared/grooming.js";
import { ModelImage } from "@/components/model3d/ModelView";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { feetInches, HEIGHT_RANGE, heightBand, heightOf, pounds, WEIGHT_RANGE, weightFor, weightOf } from "@/lib/bodySize";
import { cn } from "@/lib/utils";

const BUILDS = [
  { id: "slim", label: "Slim" },
  { id: "regular", label: "Regular" },
  { id: "athletic", label: "Athletic" },
  { id: "broad", label: "Broad" },
  { id: "curvy", label: "Curvy" },
  { id: "plus", label: "Plus" },
];
export const EYE_COLORS = [
  { hex: "#1b1310", name: "Black-brown" },
  { hex: "#3b2416", name: "Dark brown" },
  { hex: "#5a3a22", name: "Brown" },
  { hex: "#8a5a1c", name: "Amber" },
  { hex: "#6e5a2e", name: "Hazel" },
  { hex: "#4f6b3a", name: "Green" },
  { hex: "#4a6a8f", name: "Blue" },
  { hex: "#6f7a84", name: "Grey" },
];
const UNDERTONES = ["warm", "neutral", "cool"];

function Section({ title, children, hint }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {hint && <span className="text-right text-xs text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function HeadTile({ selected, onClick, label, profile, note, dim }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative flex flex-col items-center gap-1 rounded-xl border bg-muted/30 p-1.5 text-[11px] leading-tight transition hover:border-primary/60",
        selected && "border-primary bg-primary/10",
        dim && !selected && "opacity-55 hover:opacity-100",
      )}
    >
      <span className="block aspect-square w-full overflow-hidden rounded-lg bg-gradient-to-b from-muted/20 to-muted/70">
        <ModelImage kind="head" profile={profile} outfit={{}} alt={label} />
      </span>
      <span className="line-clamp-2 text-center">{label}</span>
      {note && <span className="text-center text-[10px] text-muted-foreground">{note}</span>}
      {selected && (
        <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-3" />
        </span>
      )}
    </button>
  );
}

function Swatch({ hex, label, selected, onClick, size = "size-8" }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={cn("shrink-0 rounded-full ring-offset-2 ring-offset-background transition", size, selected ? "ring-2 ring-primary" : "ring-1 ring-border hover:ring-primary/50")}
      style={{ background: hex }}
    />
  );
}

function FadePicker({ label, list, value, onChange }) {
  return (
    <div className="grid gap-1.5 sm:max-w-xs">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {list.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[11px] text-muted-foreground">{list.find((f) => f.id === value)?.hint}</p>
    </div>
  );
}

/** A style tile's caption: nothing when it fits, otherwise the cut or the growing it needs (and a hair-type mismatch). */
function fitNote(style, current, kind, hairType) {
  const fit = lengthFit(style, current, kind);
  const notes = [];
  if (fit.status === "grow") notes.push(`grow ~${fit.weeks} wk`);
  if (fit.status === "trim") notes.push(style.max === 0 ? "shave off" : `cut to ${rangeLabel(style, kind)}`);
  if (kind === "hair" && hairType && style.hairTypes && !style.hairTypes.includes(hairType)) notes.push(`for ${style.hairTypes.slice(0, 2).join("/")} hair`);
  return notes.join(" · ") || null;
}

const FIT_ORDER = { now: 0, trim: 1, grow: 2 };
/** Styles in the order you can have them: as you are, after a cut, after growing (catalogue order within each). */
const byFit = (list, current, kind) => (current === undefined || current === null ? list : list
  .map((x, i) => [x, FIT_ORDER[lengthFit(x, current, kind).status] ?? 0, i])
  .sort((a, b) => a[1] - b[1] || a[2] - b[2])
  .map(([x]) => x));

/** "27 work now · 8 after a cut · 24 need longer" */
function fitCounts(list, current, kind, unit) {
  const n = { now: 0, trim: 0, grow: 0 };
  for (const x of list) n[lengthFit(x, current, kind).status || "now"]++;
  return [`${n.now} work at ${current} ${unit}`, n.trim && `${n.trim} after a cut`, n.grow && `${n.grow} need longer`].filter(Boolean).join(" · ");
}

/**
 * Edit the look of "My Model" — face shape, skin, height, weight, build, eyes, hair and beard — with rendered 3D
 * previews. With `lengths`, hair and beard styles that can't exist at those lengths are marked, and picking one
 * moves the length into its range (so there is no "medium-length stubble").
 */
export function AvatarCustomizer({ gender = "male", value = {}, faceShape, hairType, onChange, onFaceShape, lengths, onLengths }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const [q, setQ] = useState("");
  const [onlyFits, setOnlyFits] = useState(Boolean(lengths));
  const [adjusted, setAdjusted] = useState(null);
  const base = { gender, grooming: { faceShape, hairType }, avatar: value };
  const hairAll = useMemo(() => HAIR_STYLES.filter((h) => gender === "other" || h.gender === gender), [gender]);
  // "now": wearable at the current length; "trim": a barber can cut it today. Only styles that need growing are dimmed.
  const hairFit = (h) => (lengths ? lengthFit(h, lengths.hairLength, "hair").status : "now");
  const beardFit = (b) => (lengths ? lengthFit(b, lengths.beardLength, "beard").status : "now");
  const fitsHair = (h) => hairFit(h) === "now";
  const fitsBeard = (b) => beardFit(b) === "now";
  const reachable = (status) => status !== "grow";
  const hairPool = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = byFit(s ? hairAll.filter((h) => h.name.toLowerCase().includes(s)) : hairAll, lengths?.hairLength, "hair");
    return onlyFits && lengths && !s ? list.filter((h) => reachable(hairFit(h)) || h.id === value.hairStyle) : list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hairAll, q, onlyFits, lengths?.hairLength, value.hairStyle]);
  const beardSorted = byFit(BEARD_STYLES, lengths?.beardLength, "beard");
  const beardPool = onlyFits && lengths ? beardSorted.filter((b) => reachable(beardFit(b)) || b.id === (value.beardStyle || "none")) : beardSorted;
  const tones = useMemo(() => UNDERTONES.map((u) => [u, SKIN_TONES.filter((t) => t.undertone === u)]), []);
  const skinLabel = SKIN_TONES.find((t) => t.hex === value.skinTone)?.label;
  const cm = heightOf(value, gender);
  const kg = weightOf(value, gender);
  const curHair = HAIR_STYLES.find((h) => h.id === value.hairStyle);
  const curBeard = BEARD_STYLES.find((b) => b.id === (value.beardStyle || "none"));

  const pickHair = (h) => {
    set({ hairStyle: h.id, hairName: h.name, hairFade: undefined });
    if (lengths && onLengths && !fitsHair(h)) {
      const fit = lengthFit(h, lengths.hairLength, "hair");
      const next = Math.round(lengthFor(h, lengths.hairLength) * 2) / 2;
      onLengths({ hairLength: next });
      setAdjusted(fit.status === "trim"
        ? `A barber can do ${h.name} today: hair length set to ${next} cm, the length of the cut.`
        : `${h.name} needs about ${next} cm — roughly ${fit.weeks} week${fit.weeks === 1 ? "" : "s"} of growing from ${lengths.hairLength} cm. The model shows it grown out.`);
    } else setAdjusted(null);
  };
  const pickBeard = (b) => {
    set({ beardStyle: b.id, beardName: b.name, beardFade: undefined });
    if (lengths && onLengths && !fitsBeard(b)) {
      const fit = lengthFit(b, lengths.beardLength, "beard");
      const next = Math.round(lengthFor(b, lengths.beardLength));
      onLengths({ beardLength: next });
      setAdjusted(b.id === "none"
        ? "Beard length set to 0 mm (clean shaven)."
        : fit.status === "trim"
          ? `Trim to ${next} mm for ${b.name} — you can do it today.`
          : `${b.name} needs about ${next} mm — roughly ${fit.weeks} week${fit.weeks === 1 ? "" : "s"} of growing from ${lengths.beardLength} mm. The model shows it grown.`);
    } else setAdjusted(null);
  };

  return (
    <div className="grid gap-6">
      {onFaceShape && (
        <Section title="Face shape" hint="Not sure? Scan your face later in Hair & Beard">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {FACE_SHAPE_IDS.map((id) => (
              <HeadTile
                key={id}
                label={FACE_SHAPES[id].label}
                selected={(faceShape || "oval") === id}
                onClick={() => onFaceShape(id)}
                profile={{ gender, grooming: { faceShape: id, hairType }, avatar: { ...value, hairStyle: gender === "female" ? "high-pony" : "buzz", beardStyle: "none" } }}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{FACE_SHAPES[faceShape || "oval"].summary}</p>
        </Section>
      )}

      <Section title="Skin tone" hint={skinLabel || "Monk scale 1 (lightest) to 10 (deepest)"}>
        <div className="grid gap-2">
          {tones.map(([u, list]) => (
            <div key={u} className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-xs capitalize text-muted-foreground">{u}</span>
              <div className="flex flex-wrap gap-1.5">
                {list.map((t) => (
                  <Swatch key={t.hex + u} hex={t.hex} label={t.label} size="size-7" selected={value.skinTone === t.hex} onClick={() => set({ skinTone: t.hex })} />
                ))}
              </div>
            </div>
          ))}
          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <span className="relative flex size-7 items-center justify-center overflow-hidden rounded-full ring-1 ring-border">
              <input type="color" value={value.skinTone || "#b97a56"} onChange={(e) => set({ skinTone: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
              <span className="absolute inset-0 bg-[conic-gradient(#f3d3bd,#7d4e31,#43281a,#e8b996,#f3d3bd)]" />
            </span>
            Pick an exact shade
          </label>
        </div>
      </Section>

      <div className="grid gap-5 rounded-xl border bg-muted/20 p-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Ruler className="size-4 text-brand-cyan" /> Body
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">Height</span>
              <span className="tabular-nums">
                {cm} cm <span className="text-muted-foreground">· {feetInches(cm)}</span>
              </span>
            </div>
            <Slider min={HEIGHT_RANGE[0]} max={HEIGHT_RANGE[1]} step={1} value={[cm]} onValueChange={([v]) => set({ heightCm: v, height: heightBand(v, gender) })} aria-label="Height" />
          </div>
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">Weight</span>
              <span className="tabular-nums">
                {kg} kg <span className="text-muted-foreground">· {pounds(kg)} lb</span>
              </span>
            </div>
            <Slider min={WEIGHT_RANGE[0]} max={WEIGHT_RANGE[1]} step={1} value={[kg]} onValueChange={([v]) => set({ weightKg: v })} aria-label="Weight" />
          </div>
        </div>
        <div className="grid gap-2">
          <span className="text-sm font-medium">Body shape</span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={value.build || "regular"}
            onValueChange={(v) => v && set({ build: v, weightKg: weightFor(cm, v, gender) })}
            className="grid w-full grid-cols-3 sm:grid-cols-6"
          >
            {BUILDS.map((b) => (
              <ToggleGroupItem key={b.id} value={b.id}>
                {b.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="text-xs text-muted-foreground">Shape sets your proportions and a typical weight for your height; fine-tune the weight above.</p>
        </div>
      </div>

      <Section title="Eye colour">
        <div className="flex flex-wrap gap-2">
          {EYE_COLORS.map((c) => (
            <Swatch key={c.hex} hex={c.hex} label={c.name} selected={(value.eyeColor || "#3b2416") === c.hex} onClick={() => set({ eyeColor: c.hex })} />
          ))}
        </div>
      </Section>

      <Section title="Hairstyle" hint={lengths ? fitCounts(hairAll, lengths.hairLength, "hair", "cm") : `${hairAll.length} styles`}>
        <div className="flex flex-wrap items-center gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search styles — fade, bob, curls…" className="h-9 min-w-0 flex-1" />
          {lengths && (
            <ToggleGroup type="single" variant="outline" size="sm" value={onlyFits ? "fits" : "all"} onValueChange={(v) => v && setOnlyFits(v === "fits")}>
              <ToggleGroupItem value="fits">Possible today</ToggleGroupItem>
              <ToggleGroupItem value="all">All</ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
        {adjusted && <p className="rounded-lg bg-brand-cyan/10 px-3 py-2 text-xs text-brand-cyan">{adjusted}</p>}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {hairPool.map((h) => (
            <HeadTile
              key={h.id}
              label={h.name}
              note={fitNote(h, lengths?.hairLength, "hair", hairType)}
              dim={lengths && !reachable(hairFit(h))}
              selected={value.hairStyle === h.id}
              onClick={() => pickHair(h)}
              profile={{ ...base, gender: h.gender, avatar: { ...value, hairStyle: h.id, hairFade: undefined, beardStyle: h.gender === "female" ? "none" : value.beardStyle } }}
            />
          ))}
          {!hairPool.length && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">{q ? `No style matches “${q}”.` : "No style fits this length — switch to All."}</p>}
        </div>
        {curHair?.fadeable && (
          <FadePicker label={`Fade for your ${curHair.name.toLowerCase()}`} list={HAIR_FADES} value={value.hairFade || curHair.defaultFade} onChange={(v) => set({ hairFade: v })} />
        )}
        {curHair && !curHair.fadeable && value.hairFade && value.hairFade !== "none" && (
          <p className="text-xs text-muted-foreground">{hairFade(value.hairFade).label} isn't possible with {curHair.name} — it keeps length on the sides.</p>
        )}
      </Section>

      <Section title="Hair colour">
        <div className="flex flex-wrap gap-2">
          {HAIR_COLORS.map((c) => (
            <Swatch key={c.hex} hex={c.hex} label={c.name} selected={value.hairColor === c.hex} onClick={() => set({ hairColor: c.hex })} />
          ))}
        </div>
      </Section>

      {gender !== "female" && (
        <Section
          title="Beard"
          hint={lengths ? fitCounts(BEARD_STYLES, lengths.beardLength, "beard", "mm") : `${BEARD_STYLES.length} styles`}
        >
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
            {beardPool.map((b) => (
              <HeadTile
                key={b.id}
                label={b.name}
                note={fitNote(b, lengths?.beardLength, "beard")}
                dim={lengths && !reachable(beardFit(b))}
                selected={(value.beardStyle || "none") === b.id}
                onClick={() => pickBeard(b)}
                profile={{ ...base, gender: "male", avatar: { ...value, beardStyle: b.id, beardFade: undefined } }}
              />
            ))}
          </div>
          {curBeard?.fadeable && (
            <FadePicker label={`Fade for your ${curBeard.name.toLowerCase()}`} list={BEARD_FADES} value={beardFade(value.beardFade).id} onChange={(v) => set({ beardFade: v })} />
          )}
        </Section>
      )}
    </div>
  );
}
