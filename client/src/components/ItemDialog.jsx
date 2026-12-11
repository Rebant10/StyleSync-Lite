import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarCheck, Heart, ImageIcon, RefreshCw, Scissors, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { itemLabel } from "@shared/taxonomy.js";
import { ItemThumb } from "@/components/ItemThumb";
import { ItemForm, patchOf, typeLabel } from "@/components/ItemForm";
import { Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useWardrobe } from "@/context/wardrobe";
import { api } from "@/lib/api";
import { inr, relativeDays } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ItemDialog({ item, gender, open, onOpenChange }) {
  const { upsert, remove } = useWardrobe();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);

  useEffect(() => {
    setDraft(item);
    setConfirmDelete(false);
    setShowPhoto(false);
  }, [item]);

  if (!item || !draft) return null;
  const dirty = JSON.stringify(patchOf(draft)) !== JSON.stringify(patchOf(item));
  const cpw = item.price && item.wearCount ? Math.round(item.price / item.wearCount) : null;

  const run = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run("save", async () => {
      if (!draft.color?.length) throw new Error("Pick at least one colour");
      const updated = await api.patch(`/clothes/${item._id}`, patchOf(draft));
      upsert(updated);
      toast.success("Saved");
      onOpenChange(false);
    });

  const wear = () =>
    run("wear", async () => {
      upsert(await api.post(`/clothes/${item._id}/wear`));
      toast.success(`Logged a wear for ${itemLabel(item)}`);
    });

  const favorite = () =>
    run("fav", async () => {
      const updated = await api.patch(`/clothes/${item._id}`, { favorite: !item.favorite });
      upsert(updated);
      setDraft((d) => ({ ...d, favorite: updated.favorite }));
    });

  const redetect = () =>
    run("redetect", async () => {
      const { added = [], ...updated } = await api.post(`/clothes/${item._id}/redetect`);
      upsert([updated, ...added]);
      setDraft(updated);
      toast.success(`Detected: ${itemLabel(updated)}`, added.length ? { description: `Also kept ${added.map(itemLabel).join(", ")} from this photo as a separate item.` } : undefined);
    });

  const del = () =>
    run("delete", async () => {
      await api.del(`/clothes/${item._id}`);
      remove(item._id);
      toast.success("Removed from your wardrobe");
      onOpenChange(false);
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-3xl">
        <div className="grid sm:grid-cols-[17rem_1fr]">
          <div className="border-b bg-muted/30 p-4 sm:border-r sm:border-b-0">
            <div className="relative">
              <ItemThumb item={draft} gender={gender} className="aspect-square w-full sm:aspect-[3/4]" fit="contain" preferPhoto={showPhoto} />
              {item.cutoutUrl && item.imageUrl && (
                <button
                  type="button"
                  onClick={() => setShowPhoto((v) => !v)}
                  className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-background/85 px-2 py-1 text-[11px] shadow-sm backdrop-blur hover:bg-background"
                >
                  {showPhoto ? <Scissors className="size-3" /> : <ImageIcon className="size-3" />} {showPhoto ? "Cut-out" : "Original photo"}
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-background/60 p-2">
                <p className="font-semibold tabular-nums">{item.wearCount || 0}</p>
                <p className="text-muted-foreground">wears</p>
              </div>
              <div className="rounded-lg bg-background/60 p-2">
                <p className="truncate font-semibold">{relativeDays(item.lastWornAt)}</p>
                <p className="text-muted-foreground">last worn</p>
              </div>
              <div className="rounded-lg bg-background/60 p-2">
                <p className="font-semibold tabular-nums">{cpw ? inr(cpw) : "—"}</p>
                <p className="text-muted-foreground">per wear</p>
              </div>
            </div>
            <div className="mt-3 grid gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate(`/stylist?anchor=${item._id}`)}>
                <Sparkles /> Style this piece
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate(`/try-on?item=${item._id}`)}>
                <Wand2 /> Try it on my model
              </Button>
              {item.imageUrl && (
                <Button variant="ghost" size="sm" onClick={redetect} disabled={!!busy}>
                  {busy === "redetect" ? <Spinner /> : <RefreshCw />} Detect again
                </Button>
              )}
            </div>
          </div>
          <div className="flex flex-col p-4 sm:p-5">
            <DialogHeader className="mb-4 pr-8">
              <DialogTitle className="flex items-center gap-2 text-lg">
                {itemLabel(item)}
                <button type="button" onClick={favorite} aria-label={item.favorite ? "Remove from favourites" : "Add to favourites"} className="rounded-full p-1 hover:bg-muted">
                  <Heart className={cn("size-4", item.favorite ? "fill-brand-pink text-brand-pink" : "text-muted-foreground")} />
                </button>
              </DialogTitle>
              <DialogDescription>
                {typeLabel(item)}
                {item.brand ? ` · ${item.brand}` : ""}
                {item.price ? ` · ${inr(item.price)}` : ""}
              </DialogDescription>
            </DialogHeader>
            {item.analysis?.needsReview && (
              <div className="mb-4 flex gap-2 rounded-lg bg-warning/10 p-3 text-xs text-warning">
                <AlertTriangle className="size-4 shrink-0" />
                <span>
                  {item.analysis.unknownType
                    ? "StyleSync couldn't tell what this is, so it's left out of outfit ideas. Pick the type, then save."
                    : `Detected automatically (${item.analysis.source}). Check the type and colours, then save.`}
                  {item.analysis.notes?.length ? ` ${item.analysis.notes.join(" ")}` : ""}
                </span>
              </div>
            )}
            <ItemForm value={draft} onChange={setDraft} gender={gender} />
            <div className="mt-6 flex flex-wrap items-center gap-2 border-t pt-4">
              {confirmDelete ? (
                <>
                  <span className="text-sm text-destructive">Delete for good?</span>
                  <Button size="sm" variant="destructive" onClick={del} disabled={!!busy}>
                    {busy === "delete" ? <Spinner /> : <Trash2 />} Delete
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                    Keep
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-muted-foreground">
                  <Trash2 /> Delete
                </Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button size="sm" variant="outline" onClick={wear} disabled={!!busy}>
                  {busy === "wear" ? <Spinner /> : <CalendarCheck />} Wore it today
                </Button>
                <Button size="sm" onClick={save} disabled={!!busy || !!draft.analysis?.unknownType || (!dirty && !item.analysis?.needsReview)}>
                  {busy === "save" && <Spinner />}{" "}
                  {draft.analysis?.unknownType ? "Pick a type first" : item.analysis?.needsReview && !dirty ? "Looks right" : "Save changes"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
