import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Heart, PackageMinus, Plus, Search, Shirt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { colorHex } from "@shared/colors.js";
import { CATEGORIES, itemLabel } from "@shared/taxonomy.js";
import { ItemDialog } from "@/components/ItemDialog";
import { ItemThumb } from "@/components/ItemThumb";
import { EmptyState, PageHeader, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api } from "@/lib/api";
import { capitalize } from "@/lib/format";
import { cn } from "@/lib/utils";

const SORTS = {
  new: { label: "Newest first", fn: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) },
  worn: { label: "Most worn", fn: (a, b) => (b.wearCount || 0) - (a.wearCount || 0) },
  ghost: { label: "Least worn", fn: (a, b) => (a.wearCount || 0) - (b.wearCount || 0) || String(a.lastWornAt || "").localeCompare(String(b.lastWornAt || "")) },
  fav: { label: "Favourites", fn: (a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) },
};

export default function Wardrobe() {
  const { user } = useAuth();
  const { items, byId, loading, error, reload } = useWardrobe();
  const [params, setParams] = useSearchParams();
  const cat = params.get("cat") || "all";
  const openId = params.get("item");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("new");
  const [reviewOnly, setReviewOnly] = useState(false);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: k === "item" ? false : true });
  };

  const counts = useMemo(() => {
    const c = { all: items.length };
    for (const i of items) c[i.category?.main] = (c[i.category?.main] || 0) + 1;
    return c;
  }, [items]);

  const needsReview = items.filter((i) => i.analysis?.needsReview).length;
  const samples = items.filter((i) => i.source === "starter").length;
  const isDemo = /@stylesync\.app$/.test(user?.email || "");
  const [removing, setRemoving] = useState(false);
  const removeSamples = async () => {
    setRemoving(true);
    try {
      const { removed } = await api.del("/auth/starter");
      await reload();
      toast.success(`Removed ${removed} sample pieces — it's only your clothes now`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRemoving(false);
    }
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => cat === "all" || i.category?.main === cat)
      .filter((i) => !reviewOnly || i.analysis?.needsReview)
      .filter(
        (i) =>
          !needle ||
          [i.name, i.brand, i.category?.sub, ...(i.color || []), ...(i.style || []), i.pattern, i.perfume?.family, i.perfume?.notes]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(needle)),
      )
      .sort(SORTS[sort].fn);
  }, [items, cat, q, sort, reviewOnly]);

  const openItem = openId ? byId.get(openId) : null;

  return (
    <div>
      <PageHeader
        title="Wardrobe"
        description={`${items.length} pieces · ${items.filter((i) => i.source !== "starter").length} added by you`}
        actions={
          <Button asChild>
            <Link to="/add">
              <Plus /> Add items
            </Link>
          </Button>
        }
      />

      <div className="sticky top-14 z-20 -mx-4 mb-4 bg-background/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0">
        <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-none">
          {[{ id: "all", label: "All" }, ...CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setParam("cat", c.id === "all" ? null : c.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-sm transition",
                cat === c.id ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {c.label}
              <span className={cn("ml-1.5 text-xs tabular-nums", cat === c.id ? "opacity-80" : "opacity-60")}>{counts[c.id] || 0}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search colour, type, brand, notes…" className="pl-8" />
          </div>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-40" aria-label="Sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORTS).map(([k, s]) => (
                <SelectItem key={k} value={k}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {needsReview > 0 && (
            <Button variant={reviewOnly ? "secondary" : "outline"} onClick={() => setReviewOnly((v) => !v)}>
              <AlertTriangle className="text-warning" /> {needsReview} to review
            </Button>
          )}
        </div>
      </div>

      {samples > 0 && !isDemo && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed bg-muted/30 px-4 py-3 text-sm">
          <PackageMinus className="size-4 shrink-0 text-muted-foreground" />
          <p className="mr-auto min-w-48">
            {samples} sample pieces (tagged <span className="rounded-full bg-background px-1.5 text-xs">sample</span>) are mixed in with your clothes.
            They're not yours, so outfit ideas may use them.
          </p>
          <Button size="sm" variant="outline" onClick={removeSamples} disabled={removing}>
            {removing ? <Spinner /> : <Trash2 />} Remove samples
          </Button>
        </div>
      )}

      {error ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load your wardrobe" action={<Button onClick={reload}>Try again</Button>}>
          {error.message}
        </EmptyState>
      ) : loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
          ))}
        </div>
      ) : !items.length ? (
        <EmptyState
          icon={Shirt}
          title="Your wardrobe is empty"
          action={
            <Button asChild>
              <Link to="/add">
                <Plus /> Add your first pieces
              </Link>
            </Button>
          }
        >
          Snap a few clothes and StyleSync works out the type and colours. Want to look around first? Profile has optional sample clothes.
        </EmptyState>
      ) : !shown.length ? (
        <EmptyState icon={Search} title="Nothing matches">
          Try another search{cat !== "all" ? " or category" : ""}.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((i) => (
            <button
              key={i._id}
              type="button"
              onClick={() => setParam("item", i._id)}
              className="group overflow-hidden rounded-2xl border bg-card text-left transition hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <div className="relative">
                <ItemThumb item={i} gender={user.gender} className="aspect-square w-full" rounded="rounded-none" />
                <div className="absolute top-2 right-2 flex gap-1">
                  {i.favorite && (
                    <span className="flex size-6 items-center justify-center rounded-full bg-background/80 backdrop-blur">
                      <Heart className="size-3.5 fill-brand-pink text-brand-pink" />
                    </span>
                  )}
                  {i.analysis?.needsReview && (
                    <span className="flex size-6 items-center justify-center rounded-full bg-warning/90" title="Check detected details">
                      <AlertTriangle className="size-3.5 text-black" />
                    </span>
                  )}
                </div>
                {i.source === "starter" && <span className="absolute bottom-2 left-2 rounded-full bg-background/80 px-2 py-0.5 text-[10px] text-muted-foreground backdrop-blur">sample</span>}
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-medium">{itemLabel(i)}</p>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="flex -space-x-1">
                    {(i.color || []).map((c) => (
                      <span key={c} className="size-3 rounded-full border border-card" style={{ background: colorHex(c) }} />
                    ))}
                  </span>
                  <span className="truncate">{capitalize(i.category?.sub)}</span>
                  <span className="ml-auto shrink-0 tabular-nums">{i.wearCount ? `${i.wearCount}×` : "new"}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Link
        to="/add"
        className="fixed right-4 bottom-24 z-20 flex size-14 items-center justify-center rounded-full bg-brand text-[#0b0a12] shadow-lg shadow-brand-violet/30 lg:hidden"
        aria-label="Add items"
      >
        <Plus className="size-6" />
      </Link>

      <ItemDialog item={openItem} gender={user.gender} open={Boolean(openItem)} onOpenChange={(o) => !o && setParam("item", null)} />
    </div>
  );
}
