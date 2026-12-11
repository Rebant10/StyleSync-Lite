import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Brain, Camera, Check, ChevronDown, Copy, ImagePlus, Loader2, Plus, Scissors, Sparkles, Trash2, Upload, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { blankPerfume } from "@shared/scent.js";
import { SUBS, autoName, itemLabel } from "@shared/taxonomy.js";
import { ItemThumb } from "@/components/ItemThumb";
import { ColorPicker, ItemForm, TypeSelect, patchOf, withAutoName } from "@/components/ItemForm";
import { PageHeader, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const PRESETS = {
  male: [
    ["White sneakers", "sneakers", ["white"]],
    ["Blue jeans", "jeans", ["denim"]],
    ["Black tee", "t-shirt", ["black"]],
    ["White formal shirt", "formal shirt", ["white"]],
    ["Beige chinos", "chinos", ["beige"]],
    ["Grey hoodie", "hoodie", ["gray"]],
    ["Cream kurta", "kurta", ["cream"]],
    ["Brown formal shoes", "formal shoes", ["brown"]],
    ["Black belt", "belt", ["black"]],
  ],
  female: [
    ["White sneakers", "sneakers", ["white"]],
    ["Blue jeans", "jeans", ["denim"]],
    ["White tee", "t-shirt", ["white"]],
    ["Black crop top", "crop top", ["black"]],
    ["Printed kurti", "kurti", ["teal"], { pattern: "printed" }],
    ["Floral dress", "dress", ["blush"], { pattern: "floral" }],
    ["Silk saree", "saree", ["maroon", "gold"]],
    ["Nude block heels", "heels", ["beige"]],
    ["Tan handbag", "handbag", ["tan"]],
  ],
};

const VISION_NOTE = {
  off: "Photo recognition needs a Gemini key on this server (GEMINI_API_KEY), so photos only get colours and you pick the type.",
};

function useVisionStatus() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let timer;
    let alive = true;
    const poll = async () => {
      try {
        const s = (await api.get("/status")).features?.vision;
        if (!alive) return;
        setStatus(s);
        if (s === "loading" || s === "idle") timer = setTimeout(poll, 5000);
      } catch {
        /* status is only a hint */
      }
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return status;
}

function Hint({ icon: Icon, children, tone = "muted" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]",
        tone === "warn" ? "bg-warning/12 text-warning" : tone === "good" ? "bg-success/12 text-success" : "bg-muted text-muted-foreground",
      )}
    >
      <Icon className="size-3" />
      {children}
    </span>
  );
}

function ReviewRow({ item, gender, onRemoved }) {
  const { upsert, remove } = useWardrobe();
  const [base, setBase] = useState(item);
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(null);
  const [more, setMore] = useState(false);
  const [confirmed, setConfirmed] = useState(!item.analysis?.needsReview);
  const a = base.analysis || {};
  const dirty = JSON.stringify(patchOf(draft)) !== JSON.stringify(patchOf(base));
  const main = SUBS[draft.category?.sub]?.main;
  const vision = a.source === "fashion-siglip" || a.source === "gemini";
  const sure = typeof a.confidence === "number";

  const unknown = !!draft.analysis?.unknownType;
  const edit = (patch) => setDraft((d) => ("name" in patch ? { ...d, ...patch } : withAutoName(d, { ...d, ...patch })));
  const switchType = (sub) => edit({ category: { main: SUBS[sub].main, sub }, ...(unknown && { analysis: { ...draft.analysis, unknownType: false } }) });

  const save = async () => {
    setBusy("save");
    try {
      const updated = await api.patch(`/clothes/${base._id}`, patchOf(draft));
      upsert(updated);
      setBase(updated);
      setDraft(updated);
      setConfirmed(true);
      setMore(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const del = async () => {
    setBusy("delete");
    try {
      await api.del(`/clothes/${base._id}`);
      remove(base._id);
      onRemoved?.(base._id);
    } catch (e) {
      toast.error(e.message);
      setBusy(null);
    }
  };

  return (
    <div className={cn("rounded-2xl border bg-card p-3 transition", confirmed && !dirty && "bg-card/60")}>
      <div className="grid grid-cols-[5.5rem_1fr] gap-3 sm:grid-cols-[7rem_1fr_auto] sm:items-start">
        <ItemThumb item={draft} gender={gender} className="aspect-square w-full" />
        <div className="grid min-w-0 gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="mr-1 truncate font-medium">{itemLabel(draft)}</p>
            {vision && sure && a.confidence >= 0.55 && <Hint icon={Check} tone="good">{Math.round(a.confidence * 100)}% sure</Hint>}
            {vision && sure && a.confidence < 0.55 && <Hint icon={AlertTriangle} tone="warn">Not sure — check the type</Hint>}
            {unknown && <Hint icon={AlertTriangle} tone="warn">Couldn't tell what this is — pick the type</Hint>}
            {!vision && a.source && !a.unknownType && <Hint icon={AlertTriangle} tone="warn">Detected from {a.source}</Hint>}
            {a.learned && <Hint icon={Brain}>Learned from your fixes</Hint>}
            {a.fromOutfit && <Hint icon={Scissors}>Cut from an outfit photo</Hint>}
          </div>
          {a.similarTo && (
            <p className="flex items-center gap-1.5 text-xs text-warning">
              <Copy className="size-3.5 shrink-0" /> Looks a lot like your “{a.similarTo.name}”. Added it twice?
            </p>
          )}
          {a.alternatives?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Or is it</span>
              {[a.alternatives.includes(base.category?.sub) ? null : base.category?.sub, ...a.alternatives]
                .filter((s) => s && SUBS[s])
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => switchType(s)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 capitalize transition",
                      draft.category?.sub === s ? "border-primary bg-primary/12" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                    )}
                  >
                    {s}
                  </button>
                ))}
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
            <TypeSelect value={unknown ? undefined : draft.category?.sub} onChange={switchType} className={cn("h-8", unknown && "border-warning")} />
            <ColorPicker value={draft.color || []} onChange={(color) => edit({ color })} />
          </div>
        </div>
        <div className="col-span-2 flex flex-wrap items-center gap-1.5 sm:col-span-1 sm:flex-col sm:items-stretch">
          {dirty ? (
            <Button size="sm" onClick={save} disabled={!!busy || unknown || !draft.color?.length || !draft.category?.sub}>
              {busy === "save" ? <Spinner /> : <Check />} Save
            </Button>
          ) : unknown ? (
            <Button size="sm" disabled>
              <Check /> Pick a type first
            </Button>
          ) : confirmed ? (
            <Button size="sm" variant="ghost" disabled>
              <Check /> Saved
            </Button>
          ) : (
            <Button size="sm" onClick={save} disabled={!!busy}>
              {busy === "save" ? <Spinner /> : <Check />} Looks right
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setMore((m) => !m)} aria-expanded={more}>
            <ChevronDown className={cn("transition", more && "rotate-180")} /> {main === "perfume" ? "Which perfume?" : "More"}
          </Button>
          <Button size="sm" variant="ghost" onClick={del} disabled={!!busy} className="text-muted-foreground hover:text-destructive sm:ml-0">
            {busy === "delete" ? <Spinner /> : <Trash2 />} Remove
          </Button>
        </div>
      </div>
      {more && (
        <div className="mt-3 border-t pt-3">
          <ItemForm value={draft} onChange={setDraft} gender={gender} compact />
        </div>
      )}
    </div>
  );
}

function PhotoUpload() {
  const { user } = useAuth();
  const { upsert } = useWardrobe();
  const vision = useVisionStatus();
  const [files, setFiles] = useState([]);
  const [drag, setDrag] = useState(false);
  const [running, setRunning] = useState(false);
  const [created, setCreated] = useState([]);
  const fileRef = useRef(null);
  const camRef = useRef(null);

  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.preview)), []);

  const addFiles = useCallback((list) => {
    const imgs = [...list].filter((f) => f.type.startsWith("image/"));
    if (imgs.length < list.length) toast.warning("Some files weren't images and were skipped.");
    setFiles((prev) =>
      [...prev, ...imgs.map((file) => ({ file, preview: URL.createObjectURL(file), id: `${file.name}-${file.size}-${Math.random()}`, state: "queued" }))].slice(0, 60),
    );
  }, []);

  const mark = (id, patch) => setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  const upload = async () => {
    setRunning(true);
    let added = 0;
    let failed = 0;
    for (const f of filesRef.current.filter((x) => x.state === "queued" || x.state === "failed")) {
      mark(f.id, { state: "working", error: null });
      const fd = new FormData();
      fd.append("images", f.file, f.file.name);
      try {
        const res = await api.post("/clothes/upload", fd);
        if (!res.items.length) throw new Error(res.failed?.[0]?.error || "Couldn't read this photo");
        upsert(res.items);
        setCreated((prev) => [...res.items, ...prev]);
        mark(f.id, { state: "done", count: res.items.length });
        added += res.items.length;
      } catch (e) {
        mark(f.id, { state: "failed", error: e.body?.failed?.[0]?.error || e.message });
        failed++;
      }
    }
    setRunning(false);
    if (added) toast.success(`Added ${added} item${added > 1 ? "s" : ""}. Give them a quick check below.`);
    if (failed) toast.error(`${failed} photo${failed > 1 ? "s" : ""} couldn't be added — tap Retry.`);
  };

  const clearFinished = () =>
    setFiles((prev) => {
      prev.filter((f) => f.state === "done").forEach((f) => URL.revokeObjectURL(f.preview));
      return prev.filter((f) => f.state !== "done");
    });

  const pending = files.filter((f) => f.state === "queued" || f.state === "failed").length;
  const doneCount = files.filter((f) => f.state === "done" || f.state === "failed").length;

  return (
    <div className="grid gap-5">
      {VISION_NOTE[vision] && (
        <div className="flex gap-2 rounded-2xl bg-warning/10 p-3 text-sm text-warning">
          {vision === "loading" || vision === "idle" ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
          <span>{VISION_NOTE[vision]}</span>
        </div>
      )}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn("rounded-3xl border-2 border-dashed p-6 text-center transition sm:p-10", drag ? "border-primary bg-primary/5" : "border-border")}
      >
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10">
          <ImagePlus className="size-6 text-primary" />
        </div>
        <p className="font-medium">Drop photos of your clothes, shoes, watches and perfumes</p>
        <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">
          We find the item, cut it out of the background and read its type, colours and pattern. A photo of you wearing a full outfit is split into separate pieces.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button onClick={() => fileRef.current?.click()}>
            <Upload /> Choose photos
          </Button>
          <Button variant="outline" onClick={() => camRef.current?.click()}>
            <Camera /> Take a photo
          </Button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
      </div>

      {files.length > 0 && (
        <div className="rounded-2xl border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm font-medium">
              {running ? `Analysing ${Math.min(doneCount + 1, files.length)} of ${files.length}…` : pending ? `${pending} photo${pending > 1 ? "s" : ""} ready` : "All done"}
            </p>
            {!running && files.some((f) => f.state === "done") && (
              <Button variant="ghost" size="sm" onClick={clearFinished}>
                Clear finished
              </Button>
            )}
            {!running && pending > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setFiles((prev) => prev.filter((f) => f.state === "done"))}>
                Remove unsent
              </Button>
            )}
            <Button size="sm" onClick={upload} disabled={running || !pending}>
              {running ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {running ? "Detecting…" : files.some((f) => f.state === "failed") ? "Retry" : "Add to wardrobe"}
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {files.map((f) => (
              <div key={f.id} className="group relative aspect-square overflow-hidden rounded-xl bg-muted" title={f.error || f.file.name}>
                <img src={f.preview} alt="" className={cn("h-full w-full object-cover transition", f.state === "done" && "opacity-50")} />
                {f.state === "working" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-[2px]">
                    <Loader2 className="size-5 animate-spin text-primary" />
                  </div>
                )}
                {f.state === "done" && (
                  <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded-full bg-success px-1.5 py-0.5 text-[10px] font-medium text-white">
                    <Check className="size-3" /> {f.count > 1 ? `${f.count} items` : "Added"}
                  </span>
                )}
                {f.state === "failed" && (
                  <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-destructive px-1.5 py-0.5 text-[10px] text-white">{f.error || "Failed"}</span>
                )}
                {!running && f.state !== "working" && (
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
                    className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-background/80 opacity-100 backdrop-blur sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {created.length > 0 && (
        <div className="grid gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-medium">Just added — quick check</h2>
              <p className="text-xs text-muted-foreground">Fix anything that's off. Type corrections teach the detector for your next photos.</p>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/wardrobe">Open wardrobe</Link>
            </Button>
          </div>
          {created.map((i) => (
            <ReviewRow key={i._id} item={i} gender={user.gender} onRemoved={(id) => setCreated((prev) => prev.filter((x) => x._id !== id))} />
          ))}
        </div>
      )}
    </div>
  );
}

const EMPTY_DRAFT = { category: { main: undefined, sub: "" }, color: [], name: "", pattern: "solid", fit: "regular" };

function QuickAdd() {
  const { user } = useAuth();
  const { upsert, remove } = useWardrobe();
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState([]);
  const presets = PRESETS[user.gender === "female" ? "female" : "male"];
  const main = SUBS[draft.category?.sub]?.main;

  const create = async (payload) => {
    const item = await api.post("/clothes", payload);
    upsert(item);
    setRecent((r) => [item, ...r].slice(0, 12));
    return item;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!draft.category?.sub) return toast.error("Choose what kind of item it is");
    if (!draft.color.length && main !== "perfume") return toast.error("Pick at least one colour");
    setBusy(true);
    try {
      const item = await create({ ...patchOf(draft), color: draft.color.length ? draft.color : ["gold"] });
      toast.success(`${itemLabel(item)} added`);
      const keep = { ...EMPTY_DRAFT, category: draft.category, watch: draft.watch && { ...draft.watch }, perfume: main === "perfume" ? undefined : draft.perfume };
      setDraft({ ...keep, name: autoName(keep) });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startWith = (sub) => setDraft(withAutoName(EMPTY_DRAFT, { ...EMPTY_DRAFT, category: { main: SUBS[sub].main, sub }, ...(SUBS[sub].main === "perfume" && { perfume: blankPerfume() }), ...(SUBS[sub].main === "watch" && { watch: { strap: "leather", metal: "silver", strapColor: "brown", dial: "white" } }) }));

  const addPreset = async ([name, sub, color, extra = {}]) => {
    try {
      await create({ category: { sub }, color, name, ...extra });
      toast.success(`${name} added`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const undo = async (item) => {
    try {
      await api.del(`/clothes/${item._id}`);
      remove(item._id);
      setRecent((r) => r.filter((x) => x._id !== item._id));
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="grid gap-6">
        <form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-card p-5">
          <div className="flex flex-wrap items-start gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-medium">Add without a photo</h2>
              <p className="text-sm text-muted-foreground">Great for perfumes and watches — pick from famous perfumes or describe yours, and your model wears it.</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {[
                  ["Perfume", "eau de parfum"],
                  ["Attar", "attar"],
                  ["Deodorant", "deodorant"],
                  ["Watch", "dress watch"],
                  ["Smartwatch", "smartwatch"],
                ].map(([label, sub]) => (
                  <Button key={sub} type="button" size="xs" variant={draft.category?.sub === sub ? "default" : "outline"} onClick={() => startWith(sub)}>
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            {draft.category?.sub && <ItemThumb item={draft} gender={user.gender} className="size-24 shrink-0" />}
          </div>
          <ItemForm value={draft} onChange={setDraft} gender={user.gender} compact />
          <div className="flex justify-end gap-2">
            {draft.category?.sub && (
              <Button type="button" variant="ghost" onClick={() => setDraft(EMPTY_DRAFT)}>
                Clear
              </Button>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : <Plus />} Add item
            </Button>
          </div>
        </form>

        <div className="rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-medium">
            <Zap className="size-4 text-warning" /> One-tap basics
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">Own one of these? Tap to add it in one go.</p>
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <Button key={p[0]} variant="outline" size="sm" onClick={() => addPreset(p)}>
                <Plus /> {p[0]}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <aside className="rounded-2xl border bg-card p-4 lg:sticky lg:top-6 lg:self-start">
        <h3 className="mb-3 text-sm font-medium">Added this session</h3>
        {recent.length ? (
          <ul className="grid gap-2">
            {recent.map((i) => (
              <li key={i._id} className="flex items-center gap-3">
                <ItemThumb item={i} gender={user.gender} className="size-12" />
                <span className="min-w-0 flex-1 truncate text-sm">{itemLabel(i)}</span>
                <Button variant="ghost" size="icon-sm" aria-label="Undo" onClick={() => undo(i)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing yet. Items you add appear here so you can undo mistakes.</p>
        )}
      </aside>
    </div>
  );
}

export default function AddItems() {
  return (
    <div>
      <PageHeader title="Add to wardrobe" description="Upload photos and let the detector do the typing, or quick-add pieces without a picture." />
      <Tabs defaultValue="photos">
        <TabsList className="mb-4">
          <TabsTrigger value="photos">
            <Camera /> Photos
          </TabsTrigger>
          <TabsTrigger value="quick">
            <Zap /> Quick add
          </TabsTrigger>
        </TabsList>
        <TabsContent value="photos">
          <PhotoUpload />
        </TabsContent>
        <TabsContent value="quick">
          <QuickAdd />
        </TabsContent>
      </Tabs>
    </div>
  );
}
