import { useMemo, useState } from "react";
import { PenLine, Sparkles, X } from "lucide-react";
import { KNOWN_NOTES, allNotes, blankPerfume, chosen, completePerfume, inferBestFor, noteInfo, parseNotes, profileOf } from "@shared/scent.js";
import { PERFUME_FAMILIES, PERFUME_INTENSITY, SEASONS } from "@shared/taxonomy.js";
import { FAMILY_DOT, PerfumePicker, familyLabel, perfumeFields } from "@/components/PerfumePicker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

const TIERS = [
  { id: "top", label: "Top notes", hint: "the first 15 minutes", placeholder: "e.g. bergamot, pink pepper" },
  { id: "heart", label: "Heart notes", hint: "its character, for hours", placeholder: "e.g. lavender, jasmine" },
  { id: "base", label: "Base notes", hint: "what lingers on skin", placeholder: "e.g. vetiver, musk, amber" },
];
const TIME_LABELS = { day: "Daytime", night: "Evenings", any: "Any time" };
const OCCASION_LABELS = { casual: "Casual", college: "College", office: "Office", interview: "Interview", date: "Date night", party: "Party", wedding: "Wedding", festive: "Festive", sports: "Gym", travel: "Travel" };
const AUTO = "auto";

function Field({ label, hint, children, className }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <Label className="text-xs text-muted-foreground">{label}</Label>
        {hint && <span className="text-[11px] text-muted-foreground/80">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** Notes as chips. Type and press Enter or comma; suggestions come from the notes StyleSync understands. */
function NoteInput({ value = [], onChange, placeholder, readOnly, label }) {
  const [text, setText] = useState("");
  const q = text.trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (q.length < 2) return [];
    const taken = new Set(value.map((v) => v.toLowerCase()));
    const starts = KNOWN_NOTES.filter((n) => n.startsWith(q));
    const inside = KNOWN_NOTES.filter((n) => !n.startsWith(q) && n.includes(q));
    return [...starts, ...inside].filter((n) => !taken.has(n)).slice(0, 6);
  }, [q, value]);
  const add = (raw) => {
    const next = [...value];
    for (const part of parseNotes(raw)) if (!next.some((v) => v.toLowerCase() === part.toLowerCase())) next.push(part);
    onChange(next.slice(0, 12));
    setText("");
  };
  if (readOnly && !value.length) return <p className="text-xs text-muted-foreground">—</p>;
  return (
    <div className="grid gap-1">
      <div className={cn("flex min-h-9 flex-wrap items-center gap-1 rounded-md px-1.5 py-1", !readOnly && "border border-input focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30")}>
        {value.map((n) => {
          const known = noteInfo(n);
          return (
            <span
              key={n}
              title={known ? `${familyLabel(known.family)} note` : "Not a note we know yet: it's saved, but doesn't steer suggestions"}
              className={cn("inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-2 text-xs", readOnly ? "pr-2" : "pr-1", known ? "bg-muted/50" : "border-dashed text-muted-foreground")}
            >
              {known && <span className="size-1.5 rounded-full" style={{ background: FAMILY_DOT[known.family] }} />}
              {n}
              {!readOnly && (
                <button type="button" aria-label={`Remove ${n}`} onClick={() => onChange(value.filter((x) => x !== n))} className="rounded-full p-0.5 hover:bg-muted">
                  <X className="size-3" />
                </button>
              )}
            </span>
          );
        })}
        {!readOnly && (
          <input
            aria-label={label}
            value={text}
            onChange={(e) => (/[,;]/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (text.trim()) add(text);
              } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
            }}
            onBlur={() => text.trim() && add(text)}
            placeholder={value.length ? "Add another…" : placeholder}
            className="h-6 min-w-28 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          />
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(s)}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground transition hover:border-primary hover:text-foreground"
            >
              <span className="size-1.5 rounded-full" style={{ background: FAMILY_DOT[noteInfo(s)?.family] }} />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({ on, children, onClick }) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      {...(onClick && { type: "button", "aria-pressed": on, onClick })}
      className={cn(
        "rounded-full border px-2.5 py-0.5 text-xs capitalize transition",
        on ? "border-primary bg-primary/12 text-foreground" : "text-muted-foreground",
        onClick && !on && "hover:text-foreground",
      )}
    >
      {children}
    </Tag>
  );
}

const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Seasons, occasions and time of day: chosen by the user, or worked out from the notes with the reasons shown. */
function BestFor({ perfume, sub, onChange }) {
  const own = chosen(perfume).bestFor;
  const profile = useMemo(() => profileOf(perfume, sub), [perfume, sub]);
  const guess = useMemo(() => inferBestFor(profile), [profile]);
  const bf = perfume.bestFor || guess;
  const nothingToGoOn = !profile.known.length && !perfume.catalogId && !chosen(perfume).family;
  const setOwn = (patch) => onChange({ bestFor: { ...bf, ...patch }, set: { bestFor: true } });
  return (
    <div className="grid gap-3 rounded-xl border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs text-muted-foreground">Best for</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={own ? "own" : AUTO}
          onValueChange={(v) => v && onChange(v === AUTO ? { bestFor: undefined, set: { bestFor: false } } : { bestFor: bf, set: { bestFor: true } })}
        >
          <ToggleGroupItem value={AUTO} className="text-xs">
            <Sparkles className="size-3" /> From the notes
          </ToggleGroupItem>
          <ToggleGroupItem value="own" className="text-xs">
            <PenLine className="size-3" /> I'll choose
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {!own && nothingToGoOn ? (
        <p className="text-sm text-muted-foreground">Add a few notes above and StyleSync works out the seasons, occasions and time of day it suits. Or choose them yourself.</p>
      ) : (
        <>
          <div className="grid gap-1.5">
            <span className="text-[11px] tracking-wide text-muted-foreground uppercase">Seasons</span>
            <div className="flex flex-wrap gap-1.5">
              {(own ? SEASONS : bf.seasons).map((s) => (
                <Chip key={s} on={own ? bf.seasons.includes(s) : true} onClick={own ? () => setOwn({ seasons: toggle(bf.seasons, s) }) : undefined}>
                  {s}
                </Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[11px] tracking-wide text-muted-foreground uppercase">Occasions</span>
            <div className="flex flex-wrap gap-1.5">
              {(own ? Object.keys(OCCASION_LABELS) : bf.occasions).map((o) => (
                <Chip key={o} on={own ? bf.occasions.includes(o) : true} onClick={own ? () => setOwn({ occasions: toggle(bf.occasions, o) }) : undefined}>
                  {OCCASION_LABELS[o] || o}
                </Chip>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[11px] tracking-wide text-muted-foreground uppercase">Time of day</span>
            {own ? (
              <ToggleGroup type="single" variant="outline" size="sm" value={bf.time} onValueChange={(v) => v && setOwn({ time: v })} className="w-full">
                {["day", "night", "any"].map((t) => (
                  <ToggleGroupItem key={t} value={t} className="flex-1 text-xs">
                    {TIME_LABELS[t]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : (
              <div>
                <Chip on>{TIME_LABELS[bf.time]}</Chip>
              </div>
            )}
          </div>
          {!own && guess.why.length > 0 && (
            <ul className="grid gap-0.5 border-t pt-2 text-xs text-muted-foreground">
              {guess.why.map((w) => (
                <li key={w} className="flex gap-1.5">
                  <Sparkles className="mt-0.5 size-3 shrink-0 text-primary" />
                  {w}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Pick a famous perfume from the catalogue, or describe your own by its notes. Anything left as "auto"
 * (family, strength, best for) is worked out from the notes.
 */
export function PerfumeFields({ value, onChange, gender }) {
  const sub = value.category?.sub;
  const stored = value.perfume;
  // Perfumes saved before the pyramid existed have one flat list of notes.
  const p = useMemo(() => {
    if (!stored) return blankPerfume();
    return allNotes(stored).length || !stored.notes ? stored : { ...stored, heart: parseNotes(stored.notes) };
  }, [stored]);
  const set = chosen(p);
  const fromCatalogue = Boolean(p.catalogId);
  const profile = useMemo(() => profileOf(p, sub), [p, sub]);

  const emit = (perfume, extra = {}) => onChange({ ...extra, perfume, season: perfume.bestFor.seasons, brand: perfume.brand || "" });
  const update = (patch) => emit(completePerfume({ ...p, ...patch, set: { ...set, ...patch.set } }, sub));

  return (
    <div className="grid gap-4">
      <Field label="Which perfume?">
        <PerfumePicker
          value={p}
          gender={gender}
          onPick={(entry) => {
            const f = perfumeFields(entry);
            emit(f.perfume, { category: f.category });
          }}
          onCustom={(text) => emit(completePerfume({ set: {}, label: text }, sub))}
          onClear={() => emit(blankPerfume())}
        />
      </Field>

      {!fromCatalogue && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand">
            <Input value={p.brand || ""} onChange={(e) => update({ brand: e.target.value })} placeholder="e.g. Ajmal" />
          </Field>
          <Field label="Name">
            <Input value={p.label || ""} onChange={(e) => update({ label: e.target.value })} placeholder="e.g. Wisal" />
          </Field>
        </div>
      )}

      <div className={cn("grid gap-3", fromCatalogue && "rounded-xl bg-muted/50 p-3")}>
        {fromCatalogue && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <span className="size-2.5 rounded-full" style={{ background: FAMILY_DOT[p.family] }} />
              {familyLabel(p.family)} · <span className="capitalize">{p.intensity}</span>
            </span>
            <button type="button" className="text-xs text-primary underline-offset-2 hover:underline" onClick={() => update({ catalogId: undefined })}>
              Edit the notes
            </button>
          </div>
        )}
        {TIERS.map((t) => (
          <Field key={t.id} label={t.label} hint={t.hint}>
            <NoteInput label={t.label} value={p[t.id] || []} readOnly={fromCatalogue} onChange={(list) => update({ [t.id]: list })} placeholder={t.placeholder} />
          </Field>
        ))}
        {!fromCatalogue && profile.unknown.length > 0 && (
          <p className="text-[11px] text-muted-foreground">Dashed notes aren't ones StyleSync knows yet. They're kept, but only the others shape the suggestions.</p>
        )}
      </div>

      {!fromCatalogue && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Scent family">
            <Select value={set.family ? p.family : AUTO} onValueChange={(v) => update(v === AUTO ? { set: { family: false } } : { family: v, set: { family: true } })}>
              <SelectTrigger className="w-full">
                <SelectValue>{set.family ? familyLabel(p.family) : profile.known.length ? `Auto · ${familyLabel(profile.family)}` : "Auto"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO}>Work it out from the notes</SelectItem>
                {PERFUME_FAMILIES.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    <span className="size-2 rounded-full" style={{ background: FAMILY_DOT[f.id] }} />
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Strength">
            <Select value={set.intensity ? p.intensity : AUTO} onValueChange={(v) => update(v === AUTO ? { set: { intensity: false } } : { intensity: v, set: { intensity: true } })}>
              <SelectTrigger className="w-full capitalize">
                <SelectValue>{set.intensity ? p.intensity : profile.known.length ? `Auto · ${profile.intensity}` : "Auto"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO}>Work it out from the notes</SelectItem>
                {PERFUME_INTENSITY.map((i) => (
                  <SelectItem key={i} value={i} className="capitalize">
                    {i}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      )}

      <BestFor perfume={p} sub={sub} onChange={update} />
    </div>
  );
}
