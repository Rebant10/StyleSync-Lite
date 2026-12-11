import { useMemo, useState } from "react";
import { ChevronsUpDown, PenLine, X } from "lucide-react";
import { PERFUMES, perfumeById, searchPerfumes } from "@shared/perfumes.js";
import { completePerfume } from "@shared/scent.js";
import { PERFUME_FAMILIES } from "@shared/taxonomy.js";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const FAMILY_DOT = {
  fresh: "#8fd8cf", citrus: "#f2c94c", aquatic: "#6fb7e6", aromatic: "#97b86f", fruity: "#ef8b80", floral: "#ee9cc0",
  musky: "#d8c3b8", woody: "#a87444", spicy: "#c9683f", leather: "#7a5038", oriental: "#8c3b2a", gourmand: "#b07a4a",
};
const familyLabel = (id) => PERFUME_FAMILIES.find((f) => f.id === id)?.label || id;
const FOR_WHO = { male: "men", female: "women" };

/** Turns a catalogue entry into the `perfume` + `category` fields of a wardrobe item. */
export function perfumeFields(entry) {
  return {
    category: { main: "perfume", sub: entry.type },
    perfume: completePerfume(
      {
        catalogId: entry.id,
        brand: entry.brand,
        label: entry.name,
        top: entry.top,
        heart: entry.heart,
        base: entry.base,
        family: entry.family,
        intensity: entry.intensity,
        timeOfDay: entry.time,
        set: { family: true, intensity: true, time: true, bestFor: false },
      },
      entry.type,
    ),
  };
}

/**
 * Searchable list of well-known perfumes. Picking one fills in everything; "add my own" hands the typed text
 * back so the form can switch to manual entry.
 */
export function PerfumePicker({ value, gender, onPick, onCustom, onClear, className }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [everyone, setEveryone] = useState(false);
  const forWho = everyone ? undefined : FOR_WHO[gender];
  const results = useMemo(() => searchPerfumes(query, { forWho, limit: 80 }), [query, forWho]);
  const picked = value?.catalogId ? perfumeById(value.catalogId) : null;

  const groups = useMemo(() => {
    const map = new Map();
    for (const r of results) {
      const key = query ? "Matches" : r.for === "unisex" ? "Unisex & niche" : r.for === "men" ? "For him" : "For her";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    }
    return [...map];
  }, [results, query]);

  return (
    <div className={cn("flex gap-2", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs transition outline-none hover:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          >
            {picked ? (
              <>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: FAMILY_DOT[picked.family] }} />
                <span className="truncate font-medium">{picked.name}</span>
                <span className="truncate text-muted-foreground">{picked.brand}</span>
              </>
            ) : value?.label || value?.brand ? (
              <>
                <PenLine className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{[value.brand, value.label].filter(Boolean).join(" ")}</span>
                <span className="shrink-0 text-xs text-muted-foreground">your own</span>
              </>
            ) : (
              <span className="truncate text-muted-foreground">Search {PERFUMES.length} famous perfumes and attars…</span>
            )}
            <ChevronsUpDown className="ml-auto size-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(26rem,calc(100vw-2rem))] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput value={query} onValueChange={setQuery} placeholder="Brand, name or a note like oud…" />
            {FOR_WHO[gender] && (
              <div className="flex items-center gap-1 px-2 pt-2 text-xs">
                {[
                  [false, FOR_WHO[gender] === "men" ? "Men's & unisex" : "Women's & unisex"],
                  [true, "Everything"],
                ].map(([all, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setEveryone(all)}
                    className={cn("rounded-full border px-2 py-0.5 transition", everyone === all ? "border-primary bg-primary/12" : "text-muted-foreground hover:text-foreground")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <CommandList className="max-h-80">
              <CommandEmpty className="px-3 py-4 text-left text-sm text-muted-foreground">Not in our list yet — add it as your own below.</CommandEmpty>
              {groups.map(([heading, list]) => (
                <CommandGroup key={heading} heading={heading}>
                  {list.map((p) => (
                    <CommandItem
                      key={p.id}
                      value={p.id}
                      data-checked={picked?.id === p.id}
                      onSelect={() => {
                        onPick(p);
                        setOpen(false);
                        setQuery("");
                      }}
                      className="items-start"
                    >
                      <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: FAMILY_DOT[p.family] }} />
                      <span className="grid min-w-0 gap-0.5">
                        <span className="truncate">
                          <span className="font-medium">{p.name}</span> <span className="text-muted-foreground">· {p.brand}</span>
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {familyLabel(p.family)} · {p.type} · {p.notes}
                        </span>
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
            <CommandSeparator />
            <CommandGroup>
              <CommandItem
                value="__custom__"
                onSelect={() => {
                  onCustom(query.trim());
                  setOpen(false);
                  setQuery("");
                }}
              >
                <PenLine /> {query.trim() ? `Add “${query.trim()}” as my own` : "Not listed? Add my own with notes"}
              </CommandItem>
            </CommandGroup>
          </Command>
        </PopoverContent>
      </Popover>
      {(picked || value?.label || value?.brand) && onClear && (
        <button type="button" onClick={onClear} aria-label="Clear perfume" className="flex size-9 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:text-foreground">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export { FAMILY_DOT, familyLabel };
