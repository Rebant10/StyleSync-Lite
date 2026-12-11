import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { BookmarkPlus, Camera, Download, ImageUp, KeyRound, Loader2, Moon, Plus, RotateCcw, Shuffle, Sparkles, Sun, UserRound, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { OCCASIONS, itemLabel } from "@shared/taxonomy.js";
import { myModelOpts } from "@/components/GroomingLengths";
import { ModelView } from "@/components/model3d/ModelView";
import { ItemThumb } from "@/components/ItemThumb";
import { MatchRing, PageHeader, ScoreBars, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api, assetUrl } from "@/lib/api";
import { SLOT_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";

const SLOTS = ["top", "bottom", "onepiece", "outerwear", "footwear", "watch", "perfume", "accessory"];

function SlotRow({ slot, items, selected, onPick, gender }) {
  if (!items.length) return null;
  const isMulti = slot === "accessory";
  const isOn = (id) => (isMulti ? selected.includes(id) : selected === id);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{slot === "accessory" ? "Accessories" : SLOT_LABEL[slot]}</h3>
        {(isMulti ? selected.length > 0 : selected) && (
          <button type="button" onClick={() => onPick(null)} className="text-xs text-muted-foreground hover:text-foreground">
            Remove
          </button>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
        {items.map((i) => (
          <button
            key={i._id}
            type="button"
            title={itemLabel(i)}
            aria-pressed={isOn(i._id)}
            onClick={() => onPick(i._id)}
            className={cn("shrink-0 rounded-xl ring-2 transition", isOn(i._id) ? "ring-primary" : "ring-transparent hover:ring-border")}
          >
            <ItemThumb item={i} gender={gender} className="size-16" />
          </button>
        ))}
      </div>
    </div>
  );
}

function PhotoTryOn({ refs, hasGarment }) {
  const { user, setUser } = useAuth();
  const [status, setStatus] = useState(null);
  const [mode, setMode] = useState("model");
  const [photo, setPhoto] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);
  const modelRef = useRef(null);

  useEffect(() => {
    api.get("/tryon/status").then(setStatus).catch(() => setStatus({ photo: false }));
  }, []);

  useEffect(() => {
    if (user.modelPhoto) setMode("me");
  }, [user.modelPhoto]);

  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const saveModelPhoto = async (file) => {
    const fd = new FormData();
    fd.append("photo", file);
    try {
      setUser(await api.post("/tryon/model-photo", fd));
      toast.success("Saved as your personal try-on model");
    } catch (e) {
      toast.error(e.message);
    }
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("mode", mode);
      fd.append("items", JSON.stringify(refs));
      if (mode === "me" && photo) fd.append("photo", photo);
      setResult(await api.post("/tryon/photo", fd));
    } catch (e) {
      if (e.code === "GEMINI_BILLING") setStatus((s) => ({ ...s, photo: false, reason: "billing" }));
      else setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (status && !status.photo) {
    return (
      <div className="grid gap-4 rounded-2xl border bg-card p-5">
        <div className="flex size-11 items-center justify-center rounded-xl bg-warning/15">
          <KeyRound className="size-5 text-warning" />
        </div>
        <div>
          <h3 className="font-medium">{status.reason === "billing" ? "Photo try-on needs billing on the Gemini key" : "Photo try-on needs a Gemini key"}</h3>
          {status.reason === "billing" ? (
            <p className="mt-1 text-sm text-muted-foreground">
              The Gemini key works for the stylist and photo detection, but Google gives image generation no free quota. Turn on billing for this key in Google AI Studio
              (a try-on costs a few US cents) and photo try-on switches on by itself within half an hour.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              The photo try-on uses Google's Gemini image model to put the outfit on a real photo of you, or on an AI fashion model that looks like your avatar. Add{" "}
              <code className="rounded bg-muted px-1">GEMINI_API_KEY</code> to <code className="rounded bg-muted px-1">server/.env</code> and restart the server to switch it on.
              Google doesn't include image generation in Gemini's free tier, so turn on billing for that key (a try-on costs a few US cents).
            </p>
          )}
          <p className="mt-2 text-sm text-muted-foreground">Until then, the My Model tab works fully offline.</p>
        </div>
        <div className="grid gap-2 rounded-xl bg-muted/50 p-3 text-sm">
          <p className="font-medium">Your try-on photo</p>
          <p className="text-muted-foreground">You can still save a full-body photo now. It's used as soon as photo try-on is enabled.</p>
          <div className="flex items-center gap-3">
            {user.modelPhoto && <img src={assetUrl(user.modelPhoto)} alt="Your saved try-on photo" className="h-20 w-14 rounded-lg object-cover" />}
            <Button size="sm" variant="outline" onClick={() => modelRef.current?.click()}>
              <ImageUp /> {user.modelPhoto ? "Replace photo" : "Upload full-body photo"}
            </Button>
            <input ref={modelRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && saveModelPhoto(e.target.files[0])} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 rounded-2xl border bg-card p-4">
      <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v)} className="w-full">
        <ToggleGroupItem value="me" className="flex-1">
          <Camera /> On my photo
        </ToggleGroupItem>
        <ToggleGroupItem value="model" className="flex-1">
          <UserRound /> On an AI model
        </ToggleGroupItem>
      </ToggleGroup>

      {mode === "me" && (
        <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
          {preview || user.modelPhoto ? (
            <img src={preview || assetUrl(user.modelPhoto)} alt="Your photo" className="h-24 w-16 rounded-lg object-cover" />
          ) : (
            <div className="flex h-24 w-16 items-center justify-center rounded-lg bg-muted">
              <UserRound className="size-6 text-muted-foreground" />
            </div>
          )}
          <div className="grid flex-1 gap-2 text-sm">
            <p className="text-muted-foreground">A full-body, front-facing photo in good light works best.</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImageUp /> {photo || user.modelPhoto ? "Use another photo" : "Upload photo"}
              </Button>
              {photo && (
                <Button size="sm" variant="ghost" onClick={() => saveModelPhoto(photo)}>
                  Save as my model
                </Button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
          </div>
        </div>
      )}

      <Button onClick={generate} disabled={busy || !hasGarment || (mode === "me" && !photo && !user.modelPhoto)} className="bg-brand text-[#0b0a12] hover:opacity-90">
        {busy ? <Loader2 className="animate-spin" /> : <Wand2 />} {busy ? "Rendering your look… (~15s)" : "Generate photo try-on"}
      </Button>
      {!hasGarment && <p className="text-xs text-muted-foreground">Pick at least a top, bottom or dress first.</p>}
      {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}
      {result && (
        <div className="grid gap-2">
          <img src={assetUrl(result.image)} alt="AI try-on result" className="w-full rounded-xl border" />
          {result.note && <p className="text-xs text-muted-foreground">{result.note}</p>}
          <Button variant="outline" size="sm" asChild>
            <a href={assetUrl(result.image)} download="stylesync-tryon.png">
              <Download /> Download
            </a>
          </Button>
        </div>
      )}
    </div>
  );
}

export default function TryOn() {
  const { user } = useAuth();
  const { items, byId, loading } = useWardrobe();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [occasion, setOccasion] = useState(location.state?.occasion || "casual");
  const [time, setTime] = useState(location.state?.time || "day");
  const [sel, setSel] = useState(() => ({ accessories: [], ...(location.state?.refs || {}) }));
  const [evalRes, setEvalRes] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [saving, setSaving] = useState(false);
  const seeded = useRef(false);

  const bySlot = useMemo(() => {
    const m = Object.fromEntries(SLOTS.map((s) => [s, []]));
    for (const i of items) m[i.category?.main]?.push(i);
    return m;
  }, [items]);

  useEffect(() => {
    if (seeded.current || loading) return;
    seeded.current = true;
    const itemId = params.get("item");
    const item = itemId && byId.get(itemId);
    if (item) {
      pick(item.category.main, item._id);
    } else if (!location.state?.refs && items.length) {
      const first = (s) => bySlot[s]?.[0]?._id;
      setSel({ top: first("top"), bottom: first("bottom"), footwear: first("footwear"), accessories: [] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  function pick(slot, id) {
    setSel((s) => {
      const next = { ...s };
      if (slot === "accessory") {
        next.accessories = id === null ? [] : s.accessories.includes(id) ? s.accessories.filter((x) => x !== id) : [...s.accessories, id].slice(0, 4);
        return next;
      }
      next[slot] = id === null || s[slot] === id ? undefined : id;
      if (slot === "onepiece" && next.onepiece) {
        delete next.top;
        delete next.bottom;
      }
      if ((slot === "top" || slot === "bottom") && next[slot]) delete next.onepiece;
      return next;
    });
  }

  const outfit = useMemo(
    () => ({
      top: byId.get(sel.top),
      bottom: byId.get(sel.bottom),
      onepiece: byId.get(sel.onepiece),
      outerwear: byId.get(sel.outerwear),
      footwear: byId.get(sel.footwear),
      watch: byId.get(sel.watch),
      perfume: byId.get(sel.perfume),
      accessories: sel.accessories.map((id) => byId.get(id)).filter(Boolean),
    }),
    [sel, byId],
  );

  const refs = useMemo(() => {
    const r = { accessories: sel.accessories.filter((id) => byId.has(id)) };
    for (const s of ["top", "bottom", "onepiece", "outerwear", "footwear", "watch", "perfume"]) if (sel[s] && byId.has(sel[s])) r[s] = sel[s];
    return r;
  }, [sel, byId]);
  const hasGarment = Boolean(refs.top || refs.bottom || refs.onepiece);
  const refsKey = JSON.stringify(refs);

  useEffect(() => {
    if (!hasGarment) {
      setEvalRes(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setEvaluating(true);
      try {
        setEvalRes(await api.post("/outfits/evaluate", { items: JSON.parse(refsKey), occasion, time }, { signal: ctrl.signal }));
      } catch (e) {
        if (e.name !== "AbortError") toast.error(e.message);
      } finally {
        if (!ctrl.signal.aborted) setEvaluating(false);
      }
    }, 280);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [refsKey, occasion, time, hasGarment]);

  const shuffle = () => {
    const r = (s) => {
      const list = bySlot[s];
      return list?.length ? list[Math.floor(Math.random() * list.length)]._id : undefined;
    };
    const useOne = bySlot.onepiece.length && Math.random() < 0.3;
    setSel({
      ...(useOne ? { onepiece: r("onepiece") } : { top: r("top"), bottom: r("bottom") }),
      footwear: r("footwear"),
      outerwear: Math.random() < 0.4 ? r("outerwear") : undefined,
      watch: Math.random() < 0.7 ? r("watch") : undefined,
      perfume: r("perfume"),
      accessories: [],
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.post("/outfits", { items: refs, occasion, time, match: evalRes?.match, weather: evalRes?.weather, explanation: evalRes?.reasons?.join(" "), source: "tryon" });
      toast.success("Look saved", { action: { label: "View", onClick: () => navigate("/looks") } });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const sugg = evalRes?.suggestions;

  return (
    <div>
      <PageHeader
        eyebrow="Try-On Studio"
        title="Dress your model"
        description="Mix any pieces from your wardrobe and see them on your own model instantly — with a live style score."
        actions={
          <>
            <Button variant="outline" onClick={shuffle} disabled={!items.length}>
              <Shuffle /> Shuffle
            </Button>
            <Button variant="ghost" onClick={() => setSel({ accessories: [] })}>
              <RotateCcw /> Clear
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="grid content-start gap-4 lg:sticky lg:top-6 lg:self-start">
          <Tabs defaultValue="model">
            <TabsList className="w-full">
              <TabsTrigger value="model" className="flex-1">
                <UserRound /> My Model
              </TabsTrigger>
              <TabsTrigger value="photo" className="flex-1">
                <Sparkles /> Photo try-on
              </TabsTrigger>
            </TabsList>
            <TabsContent value="model">
              <div className="stage-glow relative h-[26rem] rounded-2xl border bg-card/50 sm:h-[32rem]">
                <ModelView live profile={user} outfit={outfit} opts={myModelOpts(user)} alt="My Model wearing this outfit" />
                {hasGarment && (
                  <div className="absolute top-3 right-3">
                    <MatchRing value={evalRes?.match || 0} size={60} className={cn(evaluating && "opacity-60")} />
                  </div>
                )}
                <Link to="/profile" className="absolute bottom-3 left-3 rounded-full bg-background/70 px-2.5 py-1 text-[11px] text-muted-foreground backdrop-blur hover:text-foreground">
                  Edit my model
                </Link>
              </div>
            </TabsContent>
            <TabsContent value="photo">
              <PhotoTryOn refs={refs} hasGarment={hasGarment} />
            </TabsContent>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={occasion} onValueChange={setOccasion}>
              <SelectTrigger className="flex-1" aria-label="Occasion">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OCCASIONS.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToggleGroup type="single" variant="outline" value={time} onValueChange={(v) => v && setTime(v)}>
              <ToggleGroupItem value="day" aria-label="Day">
                <Sun />
              </ToggleGroupItem>
              <ToggleGroupItem value="evening" aria-label="Evening">
                <Moon />
              </ToggleGroupItem>
            </ToggleGroup>
            <Button onClick={save} disabled={!hasGarment || saving}>
              {saving ? <Spinner /> : <BookmarkPlus />} Save
            </Button>
          </div>

          {evalRes?.breakdown && (
            <div className="grid gap-3 rounded-2xl border bg-card p-4">
              <ScoreBars breakdown={evalRes.breakdown} />
              <ul className="grid gap-1 text-sm">
                {evalRes.reasons?.map((r) => (
                  <li key={r} className="flex gap-2">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-cyan" /> {r}
                  </li>
                ))}
              </ul>
              {(sugg?.watch || sugg?.perfume) && (
                <div className="grid gap-2 border-t pt-3">
                  {[
                    ["watch", sugg.watch, sugg.watchNote],
                    ["perfume", sugg.perfume, sugg.perfumeNote],
                  ]
                    .filter(([, item]) => item)
                    .map(([slot, item, note]) => (
                      <div key={slot} className="flex items-center gap-3">
                        <ItemThumb item={item} gender={user.gender} className="size-11" />
                        <p className="flex-1 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">Add {itemLabel(item)}</span> — {note}
                        </p>
                        <Button size="icon-sm" variant="outline" onClick={() => pick(slot, item._id)} aria-label={`Add ${itemLabel(item)}`}>
                          <Plus />
                        </Button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="grid content-start gap-5 rounded-2xl border bg-card p-4">
          {!loading && !items.length ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Your wardrobe is empty.{" "}
              <Link to="/add" className="text-foreground underline">
                Add clothes
              </Link>{" "}
              to start trying on.
            </div>
          ) : (
            SLOTS.map((slot) => (
              <SlotRow
                key={slot}
                slot={slot}
                items={bySlot[slot]}
                selected={slot === "accessory" ? sel.accessories : sel[slot]}
                onPick={(id) => pick(slot, id)}
                gender={user.gender}
              />
            ))
          )}
          {sel.onepiece && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <X className="size-3" /> Tops and bottoms are hidden while a one-piece is on.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
