import { BEARD_LENGTHS, beardLengthInfo, DEFAULT_LENGTHS, HAIR_LENGTHS, hairLengthInfo, reconcileStyles } from "@shared/grooming.js";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const HAIR_TYPES = ["straight", "wavy", "curly", "coily"];
const GROWTH = [
  { id: "none", label: "Can't grow" },
  { id: "patchy", label: "Patchy" },
  { id: "medium", label: "Medium" },
  { id: "full", label: "Full" },
];

export const lengthsOf = (user, gender = user?.gender) => {
  const g = user?.grooming || {};
  const d = DEFAULT_LENGTHS[gender] || DEFAULT_LENGTHS.male;
  return {
    hairLength: g.hairLength ?? d.hairLength,
    beardLength: g.beardLength ?? d.beardLength,
    hairType: g.hairType || "straight",
    beardGrowth: g.beardGrowth || "medium",
  };
};

/** Render options for the user's own model ("My Model"): their saved hair and beard lengths. */
export const myModelOpts = (user) => {
  const { hairLength, beardLength } = lengthsOf(user);
  return { hairLength, beardLength };
};

/**
 * The avatar after new lengths: a hair or beard style that can't exist at that length (stubble at 25 mm) is
 * swapped for the closest one that can. Returns the avatar and a sentence saying what changed, or null.
 */
export function reconcileAvatar(avatar, lengths, gender) {
  const r = reconcileStyles({ hairStyle: avatar.hairStyle, beardStyle: avatar.beardStyle || "none", gender }, lengths);
  if (!r.changed.length) return { avatar, message: null };
  const next = { ...avatar };
  const parts = [];
  for (const c of r.changed) {
    if (c.kind === "hair") Object.assign(next, { hairStyle: c.to.id, hairName: c.to.name, hairFade: undefined });
    else Object.assign(next, { beardStyle: c.to.id, beardName: c.to.name, beardFade: undefined });
    const len = c.kind === "hair" ? `${lengths.hairLength} cm` : `${lengths.beardLength} mm`;
    parts.push(`${c.from.name} isn't possible at ${len}, so your model switched to ${c.to.name}.`);
  }
  return { avatar: next, message: parts.join(" ") };
}

function LengthSlider({ label, list, unit, keyName, value, onChange, info }) {
  const idx = list.indexOf(info(value));
  const cur = list[idx];
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm">
          {cur.label} <span className="text-muted-foreground">· {value} {unit}</span>
        </span>
      </div>
      <Slider min={0} max={list.length - 1} step={1} value={[idx]} onValueChange={([i]) => onChange(list[i][keyName])} aria-label={label} />
      <p className="text-xs text-muted-foreground">{cur.hint}</p>
    </div>
  );
}

/** Current hair and beard length, texture and beard growth — what the stylist needs to suggest reachable styles. */
export function GroomingLengths({ gender = "male", value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="grid gap-5">
      <LengthSlider label="Hair length now" list={HAIR_LENGTHS} unit="cm" keyName="cm" value={value.hairLength} info={hairLengthInfo} onChange={(hairLength) => set({ hairLength })} />
      {gender !== "female" && (
        <LengthSlider label="Beard length now" list={BEARD_LENGTHS} unit="mm" keyName="mm" value={value.beardLength} info={beardLengthInfo} onChange={(beardLength) => set({ beardLength })} />
      )}
      <div className="grid gap-2">
        <span className="text-sm font-medium">Hair texture</span>
        <ToggleGroup type="single" variant="outline" value={value.hairType} onValueChange={(v) => v && set({ hairType: v })} className="grid w-full grid-cols-4">
          {HAIR_TYPES.map((t) => (
            <ToggleGroupItem key={t} value={t} className="capitalize">
              {t}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {gender !== "female" && (
        <div className="grid gap-2">
          <span className="text-sm font-medium">Beard growth</span>
          <ToggleGroup type="single" variant="outline" value={value.beardGrowth} onValueChange={(v) => v && set({ beardGrowth: v })} className="grid w-full grid-cols-4">
            {GROWTH.map((t) => (
              <ToggleGroupItem key={t.id} value={t.id} className="text-xs sm:text-sm">
                {t.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
    </div>
  );
}
