import { Plus, Wand2, X } from "lucide-react";
import { PALETTE } from "@shared/colors.js";
import { blankPerfume } from "@shared/scent.js";
import { CATEGORIES, FITS, PATTERNS, SEASONS, STYLE_TAGS, SUBS, WATCH_DIALS, WATCH_METALS, WATCH_STRAPS, autoName, seasonsFor, subsFor } from "@shared/taxonomy.js";
import { PerfumeFields } from "@/components/PerfumeFields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { capitalize } from "@/lib/format";
import { cn } from "@/lib/utils";

const FORMALITY = ["", "Gym / lounge", "Casual", "Smart casual", "Office", "Black tie"];

export function TypeSelect({ value, onChange, className, mains }) {
  const cats = CATEGORIES.filter((c) => !mains || mains.includes(c.id));
  return (
    <Select value={value || ""} onValueChange={onChange}>
      <SelectTrigger className={cn("w-full capitalize", className)}>
        <SelectValue placeholder="What is it?" />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {cats.map((c) => (
          <SelectGroup key={c.id}>
            <SelectLabel>{c.label}</SelectLabel>
            {subsFor(c.id).map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ColorPicker({ value = [], onChange, max = 3 }) {
  const add = (name) => !value.includes(name) && onChange([...value, name].slice(0, max));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((c, i) => (
        <span key={c} className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 py-0.5 pr-1 pl-1 text-xs capitalize">
          <span className="size-4 rounded-full border border-foreground/15" style={{ background: PALETTE[c] || c }} />
          {c}
          {i === 0 && <span className="text-[10px] text-muted-foreground">main</span>}
          <button type="button" aria-label={`Remove ${c}`} onClick={() => onChange(value.filter((x) => x !== c))} className="rounded-full p-0.5 hover:bg-muted">
            <X className="size-3" />
          </button>
        </span>
      ))}
      {value.length < max && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-1 text-xs text-muted-foreground hover:text-foreground">
              <Plus className="size-3" /> Colour
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2" align="start">
            <div className="grid grid-cols-8 gap-1.5">
              {Object.entries(PALETTE).map(([name, hex]) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={name}
                  onClick={() => add(name)}
                  className={cn("size-7 rounded-full border border-foreground/15 transition hover:scale-110", value.includes(name) && "ring-2 ring-primary ring-offset-1 ring-offset-popover")}
                  style={{ background: hex }}
                />
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function Chips({ options, value = [], onChange, max = 8 }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o].slice(0, max))}
            className={cn("rounded-full border px-2.5 py-0.5 text-xs capitalize transition", on ? "border-primary bg-primary/12 text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function Field({ label, children, className }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function SimpleSelect({ value, onChange, options, labels }) {
  return (
    <Select value={value || ""} onValueChange={onChange}>
      <SelectTrigger className="w-full capitalize">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o} className="capitalize">
            {labels?.[o] || o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const STRAP_COLORS = ["black", "brown", "tan", "chocolate", "navy", "silver", "gold", "rose gold", "gunmetal", "white", "green", "olive", "gray", "orange", "red"];

/** True while the item's name is still the one StyleSync generated (so it should keep following edits). */
export const hasAutoName = (item) => !item?.name || item.name === autoName(item);

/** Apply a change to a draft, regenerating the name unless the user has typed their own. */
export function withAutoName(prev, next) {
  return hasAutoName(prev) ? { ...next, name: autoName(next) } : next;
}

const sameSet = (a = [], b = []) => a.length === b.length && a.every((x) => b.includes(x));
const isPerfume = (item) => (SUBS[item?.category?.sub]?.main || item?.category?.main) === "perfume";

/** Seasons follow the type, name and colours the same way, until the user picks their own. */
function withAutoSeason(prev, next, patch) {
  if ("season" in patch || isPerfume(next) || !sameSet(prev.season, seasonsFor(prev).seasons)) return next;
  return { ...next, season: seasonsFor(next).seasons };
}

function SeasonNote({ value, onUse }) {
  const { seasons, why } = seasonsFor(value);
  if (!why.length) return null;
  const own = !sameSet(value.season, seasons);
  return (
    <div className="grid gap-1 text-xs text-muted-foreground">
      {why.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {own && (
        <p>
          The rules would pick {seasons.join(", ")}.{" "}
          <button type="button" className="text-primary hover:underline" onClick={() => onUse(seasons)}>
            Use those
          </button>
        </p>
      )}
    </div>
  );
}

export function WatchFields({ value, onChange }) {
  const w = { strap: "leather", metal: "silver", strapColor: "brown", dial: "white", ...value };
  const set = (k) => (v) => {
    const next = { ...w, [k]: v, ...(k === "strap" && v === "metal" && { strapColor: w.metal }) };
    if (next.strapColor !== w.strapColor) delete next.strapHex;
    onChange(next);
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field label="Strap">
        <SimpleSelect value={w.strap} onChange={set("strap")} options={WATCH_STRAPS} />
      </Field>
      <Field label="Case metal">
        <SimpleSelect value={w.metal} onChange={set("metal")} options={WATCH_METALS} />
      </Field>
      <Field label="Strap colour">
        <SimpleSelect value={w.strapColor} onChange={set("strapColor")} options={!w.strapColor || STRAP_COLORS.includes(w.strapColor) ? STRAP_COLORS : [w.strapColor, ...STRAP_COLORS]} />
      </Field>
      <Field label="Dial">
        <SimpleSelect value={w.dial} onChange={set("dial")} options={WATCH_DIALS} />
      </Field>
    </div>
  );
}

/**
 * Editable fields for a wardrobe item. `value` is a draft; `onChange` receives the whole next draft.
 * `compact` keeps just what's needed to add an item quickly.
 */
export function ItemForm({ value, onChange, gender, compact = false }) {
  const set = (patch) => onChange(withAutoSeason(value, "name" in patch ? { ...value, ...patch } : withAutoName(value, { ...value, ...patch }), patch));
  const sub = value.category?.sub;
  const main = SUBS[sub]?.main || value.category?.main;
  const isGarment = main && !["watch", "perfume", "accessory"].includes(main);
  const auto = hasAutoName(value) && value.name;
  const changeType = (s) => {
    const nextMain = SUBS[s].main;
    set({
      category: { main: nextMain, sub: s },
      ...(value.analysis?.unknownType && { analysis: { ...value.analysis, unknownType: false } }),
      ...(nextMain === "watch" && !value.watch && { watch: { strap: "leather", metal: "silver", strapColor: "brown", dial: "white" } }),
      ...(nextMain === "perfume" && !value.perfume && { perfume: blankPerfume() }),
    });
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <TypeSelect value={value.analysis?.unknownType ? undefined : sub} onChange={changeType} />
        </Field>
        <div className="grid gap-1.5">
          <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Name
            {auto ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 text-[10px] text-primary" title="Updates when you change the type, colours or pattern">
                <Wand2 className="size-2.5" /> auto
              </span>
            ) : value.name ? (
              <button type="button" className="text-[10px] text-primary hover:underline" onClick={() => onChange({ ...value, name: autoName(value) })}>
                use “{autoName(value)}”
              </button>
            ) : null}
          </Label>
          <Input value={value.name || ""} onChange={(e) => set({ name: e.target.value })} placeholder={main === "perfume" ? "Filled in when you pick a perfume" : "Filled in from type & colours"} />
        </div>
      </div>

      {main === "perfume" && <PerfumeFields value={value} onChange={set} gender={gender} />}

      <Field label={main === "perfume" ? "Bottle colour" : main === "watch" ? "Main colours" : "Colours (main first)"}>
        <ColorPicker value={value.color || []} onChange={(color) => set({ color })} />
      </Field>

      {isGarment && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Pattern">
            <SimpleSelect value={value.pattern || "solid"} onChange={(pattern) => set({ pattern })} options={PATTERNS} />
          </Field>
          <Field label="Fit">
            <SimpleSelect value={value.fit || "regular"} onChange={(fit) => set({ fit })} options={FITS} />
          </Field>
        </div>
      )}

      {main === "watch" && <WatchFields value={value.watch} onChange={(watch) => set({ watch })} />}

      {!compact && <ItemExtras value={value} set={set} main={main} />}
    </div>
  );
}

function ItemExtras({ value, set, main }) {
  return (
    <>
      <Field label={`Formality — ${FORMALITY[value.formality || 2]}`}>
        <Slider min={1} max={5} step={1} value={[value.formality || 2]} onValueChange={([f]) => set({ formality: f })} className="py-2" />
      </Field>

      {main !== "perfume" && (
        <Field label="Style">
          <Chips options={STYLE_TAGS} value={value.style || []} onChange={(style) => set({ style })} />
        </Field>
      )}
      {main !== "perfume" && (
        <Field label="Seasons">
          <Chips options={["all", ...SEASONS]} value={value.season || []} onChange={(season) => set({ season })} />
          <SeasonNote value={value} onUse={(season) => set({ season })} />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-4">
        {main !== "perfume" && (
          <Field label="Brand">
            <Input value={value.brand || ""} onChange={(e) => set({ brand: e.target.value })} placeholder="Optional" />
          </Field>
        )}
        <Field label="Price (₹)">
          <Input type="number" inputMode="numeric" min={0} value={value.price ?? ""} onChange={(e) => set({ price: e.target.value === "" ? null : Number(e.target.value) })} placeholder="For cost-per-wear" />
        </Field>
      </div>
      <Field label={main === "perfume" ? "Personal notes" : "Notes"}>
        <Textarea
          rows={2}
          value={value.notes || ""}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder={main === "perfume" ? "Bought at the airport, a sample to finish…" : "Dry clean only, gift from Didi…"}
        />
      </Field>
    </>
  );
}

export const typeLabel = (item) => capitalize(item?.category?.sub || item?.category?.main || "item");

/** Fields the API accepts on PATCH, picked from a draft. */
export function patchOf(draft) {
  const keys = ["name", "brand", "notes", "color", "pattern", "fit", "style", "season", "formality", "price", "favorite", "watch", "perfume"];
  const out = Object.fromEntries(keys.filter((k) => draft[k] !== undefined).map((k) => [k, draft[k]]));
  if (draft.category?.sub) out.category = { sub: draft.category.sub };
  const main = SUBS[draft.category?.sub]?.main || draft.category?.main;
  if (main !== "watch") delete out.watch;
  if (main !== "perfume") delete out.perfume;
  return out;
}
