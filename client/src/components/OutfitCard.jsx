import { useState } from "react";
import { BookmarkPlus, ChevronDown, Droplets, Scissors, Sparkles, ThumbsDown, ThumbsUp, Watch, Wand2 } from "lucide-react";
import { itemLabel } from "@shared/taxonomy.js";
import { myModelOpts } from "@/components/GroomingLengths";
import { ItemThumb } from "@/components/ItemThumb";
import { ModelView } from "@/components/model3d/ModelView";
import { MatchRing, ScoreBars } from "@/components/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { piecesList, SLOT_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Strip of the pieces in a look, used by cards, saved looks and the planner. */
export function PiecesStrip({ items, gender, size = "size-14", className, onPick }) {
  const list = piecesList(items);
  return (
    <div className={cn("flex gap-2 overflow-x-auto scrollbar-none", className)}>
      {list.map(([role, item], i) => (
        <Tooltip key={`${role}-${item._id || i}`}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => onPick?.(item)}
              className={cn("shrink-0 rounded-xl ring-1 ring-border transition hover:ring-brand-cyan focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", !onPick && "cursor-default")}
            >
              <ItemThumb item={item} gender={gender} className={size} />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <span className="text-muted-foreground">{SLOT_LABEL[role]} · </span>
            {itemLabel(item)}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

/** Render options that put the outfit's suggested hair and beard styling on the model. */
export function groomingOpts(grooming) {
  if (!grooming) return undefined;
  const o = {};
  if (grooming.hair?.id) Object.assign(o, { hairStyle: grooming.hair.id, hairLength: grooming.lengths?.hairLength });
  if (grooming.beard?.id) Object.assign(o, { beardStyle: grooming.beard.id, beardLength: grooming.beard.mm });
  return Object.keys(o).length ? o : undefined;
}

export function GroomingNote({ grooming, className }) {
  if (!grooming?.hair && !grooming?.beard) return null;
  return (
    <div className={cn("flex gap-2 rounded-xl bg-muted/50 p-3 text-xs", className)}>
      <Scissors className="mt-0.5 size-3.5 shrink-0 text-brand-violet" />
      <div className="grid gap-1">
        {grooming.hair && (
          <p>
            <span className="font-medium">Hair: {grooming.hair.name}.</span> <span className="text-muted-foreground">{grooming.hair.tip}</span>
          </p>
        )}
        {grooming.beard && (
          <p>
            <span className="font-medium">Beard: {grooming.beard.name}.</span> <span className="text-muted-foreground">{grooming.beard.tip}</span>
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * One recommended look: the user's model wearing it, the pieces, the match score and why it works.
 * Actions are optional so the same card works in the stylist, dashboard and planner.
 */
export function OutfitCard({ outfit, profile, index, best, rankingReason, feedback, saved, busy, onLike, onDislike, onSave, onTryOn, onPickItem, className, compact }) {
  const [open, setOpen] = useState(false);
  // The card shows the user's own model as they are; the suggested cut is one tap away.
  const [groomed, setGroomed] = useState(false);
  const items = outfit.items || {};
  const gender = profile?.gender;
  const notes = outfit.notes || {};
  const suggested = groomingOpts(outfit.grooming);
  const showSuggested = groomed && suggested;
  return (
    <article className={cn("group overflow-hidden rounded-2xl border bg-card", best && "ring-1 ring-brand-cyan/50", className)}>
      <div className={cn("grid", compact ? "grid-cols-[8.5rem_1fr]" : "sm:grid-cols-[13rem_1fr]")}>
        <div className={cn("stage-glow relative flex items-end justify-center bg-muted/30", compact ? "h-56" : "h-72 sm:h-auto sm:min-h-[22rem]")}>
          <ModelView
            profile={profile}
            outfit={items}
            opts={showSuggested ? suggested : myModelOpts(profile)}
            alt={showSuggested ? `Look ${index + 1} on your model with the suggested grooming` : `Look ${index + 1} on your model`}
            className="absolute inset-0"
          />
          {best && (
            <Badge className="absolute top-3 left-3 bg-brand text-[#0b0a12]">
              <Sparkles /> Stylist pick
            </Badge>
          )}
          {suggested && !compact && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              aria-pressed={Boolean(showSuggested)}
              onClick={() => setGroomed((v) => !v)}
              className="absolute bottom-2 left-2 h-7 gap-1.5 rounded-full px-2.5 text-xs shadow-sm"
            >
              <Scissors className="size-3.5" />
              {showSuggested ? "Show my look" : "Try suggested cut"}
            </Button>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3 p-4">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Look {index + 1}</p>
              <h3 className="mt-0.5 line-clamp-2 font-medium">
                {piecesList(items)
                  .filter(([r]) => ["top", "bottom", "onepiece"].includes(r))
                  .map(([, i]) => itemLabel(i))
                  .join(" + ")}
              </h3>
              {rankingReason && <p className="mt-1 text-sm text-muted-foreground">{rankingReason}</p>}
            </div>
            <MatchRing value={outfit.match} />
          </div>

          <PiecesStrip items={items} gender={gender} onPick={onPickItem} />

          {!compact && (
            <ul className="grid gap-1.5 text-sm">
              {(outfit.reasons || []).slice(0, 3).map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-cyan" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          )}

          {!compact && (notes.watch || notes.perfume || notes.watchSuggestion || notes.perfumeSuggestion) && (
            <div className="grid gap-2 rounded-xl bg-muted/50 p-3 text-xs sm:grid-cols-2">
              {(notes.watch || notes.watchSuggestion) && (
                <p className="flex gap-2">
                  <Watch className="mt-0.5 size-3.5 shrink-0 text-brand-cyan" />
                  <span>{notes.watch || notes.watchSuggestion}</span>
                </p>
              )}
              {(notes.perfume || notes.perfumeSuggestion) && (
                <p className="flex gap-2">
                  <Droplets className="mt-0.5 size-3.5 shrink-0 text-brand-pink" />
                  <span>
                    {notes.perfume || notes.perfumeSuggestion}
                    {notes.perfumeTip && <span className="text-muted-foreground"> {notes.perfumeTip}</span>}
                  </span>
                </p>
              )}
            </div>
          )}

          {!compact && <GroomingNote grooming={outfit.grooming} />}

          {outfit.breakdown && !compact && (
            <div>
              <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} /> Score breakdown
              </button>
              {open && <ScoreBars breakdown={outfit.breakdown} className="mt-2" />}
            </div>
          )}

          {(onLike || onSave || onTryOn) && (
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
              {onLike && (
                <Button size="sm" variant={feedback === "like" ? "default" : "outline"} onClick={onLike} disabled={busy} aria-pressed={feedback === "like"}>
                  <ThumbsUp /> Love it
                </Button>
              )}
              {onDislike && (
                <Button size="sm" variant={feedback === "dislike" ? "secondary" : "ghost"} onClick={onDislike} disabled={busy} aria-pressed={feedback === "dislike"}>
                  <ThumbsDown /> Not me
                </Button>
              )}
              <div className="ml-auto flex gap-2">
                {onTryOn && (
                  <Button size="sm" variant="ghost" onClick={onTryOn}>
                    <Wand2 /> Try on
                  </Button>
                )}
                {onSave && (
                  <Button size="sm" variant={saved ? "secondary" : "outline"} onClick={onSave} disabled={busy || saved}>
                    <BookmarkPlus /> {saved ? "Saved" : "Save"}
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
