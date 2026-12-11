import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, CalendarCheck, Check, Droplets, ListChecks, Plus, RefreshCw, Scissors, Shirt, Sparkles, Watch } from "lucide-react";
import { toast } from "sonner";
import { FACE_SHAPES } from "@shared/grooming.js";
import { OCCASIONS } from "@shared/taxonomy.js";
import { ModelImage, ModelView } from "@/components/model3d/ModelView";
import { ItemThumb } from "@/components/ItemThumb";
import { MatchRing, Spinner, WeatherBadge, weatherIcon } from "@/components/bits";
import { myModelOpts } from "@/components/GroomingLengths";
import { GroomingNote, PiecesStrip } from "@/components/OutfitCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api, qs } from "@/lib/api";
import { refsOf } from "@/lib/constants";
import { dayLabel, firstName, greeting, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

const CHECKLIST = [
  { label: "Tops", mains: ["top", "onepiece"] },
  { label: "Bottoms", mains: ["bottom", "onepiece"] },
  { label: "Shoes", mains: ["footwear"] },
  { label: "Layers", mains: ["outerwear"] },
  { label: "Watch", mains: ["watch"] },
  { label: "Perfume", mains: ["perfume"] },
];

const defaultOccasion = () => (new Date().getDay() === 0 ? "casual" : "college");

function Stat({ icon: Icon, label, value, to }) {
  return (
    <Link to={to} className="rounded-2xl border bg-card p-4 transition hover:border-primary/50">
      <Icon className="mb-2 size-4 text-muted-foreground" />
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Link>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { items, loading: itemsLoading } = useWardrobe();
  const navigate = useNavigate();
  const [occasion, setOccasion] = useState(defaultOccasion);
  const [rec, setRec] = useState(null);
  const [recError, setRecError] = useState(null);
  const [loadingRec, setLoadingRec] = useState(true);
  const [week, setWeek] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadRec = useCallback(async (occ) => {
    setLoadingRec(true);
    setRecError(null);
    try {
      setRec(await api.get(`/outfits/recommend${qs({ occasion: occ, limit: 3 })}`));
    } catch (e) {
      setRecError(e.message);
    } finally {
      setLoadingRec(false);
    }
  }, []);

  useEffect(() => {
    loadRec(occasion);
  }, [occasion, loadRec, user.homeCity]);

  useEffect(() => {
    api.get("/planner").then(setWeek).catch(() => setWeek({ days: [] }));
  }, []);

  const best = rec?.outfits?.[rec.stylist?.bestIndex ?? 0] || rec?.outfits?.[0];
  const today = week?.days?.find((d) => d.date === todayISO());

  const wearToday = async () => {
    if (!best) return;
    setBusy(true);
    try {
      const date = todayISO();
      await api.put(`/planner/${date}`, { items: refsOf(best.items), occasion, match: best.match, note: best.reasons?.[0] });
      await api.post(`/planner/${date}/worn`);
      toast.success("Logged as today's outfit — your taste model just learned from it.");
      api.get("/planner").then(setWeek).catch(() => {});
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const count = (m) => items.filter((i) => i.category?.main === m).length;
  const own = items.filter((i) => i.source !== "starter").length;
  const checklist = CHECKLIST.map((c) => ({ ...c, n: items.filter((i) => i.source !== "starter" && c.mains.includes(i.category?.main)).length }));
  const covered = checklist.filter((c) => c.n > 0).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()},</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{firstName(user.name)}</h1>
        </div>
        <WeatherBadge weather={rec?.weather} />
      </div>

      <section className="overflow-hidden rounded-3xl border bg-card">
        <div className="grid md:grid-cols-[17rem_1fr]">
          <div className="stage-glow relative flex h-80 items-end justify-center bg-muted/30 md:h-auto md:min-h-[24rem]">
            {loadingRec && !best ? (
              <Skeleton className="m-6 h-[85%] w-1/2 rounded-full" />
            ) : (
              <ModelView profile={user} outfit={best?.items || {}} opts={myModelOpts(user)} alt="Today's look on your model" className="absolute inset-0" />
            )}
            {today?.plan?.worn && (
              <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-1 text-xs text-success">
                <CalendarCheck className="size-3" /> Outfit logged today
              </span>
            )}
          </div>
          <div className="flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-xs font-medium tracking-wider text-brand-cyan uppercase">Today's pick</p>
              <Select value={occasion} onValueChange={setOccasion}>
                <SelectTrigger size="sm" className="w-44" aria-label="Occasion">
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
              <Button size="icon-sm" variant="ghost" onClick={() => loadRec(occasion)} aria-label="Refresh" disabled={loadingRec}>
                <RefreshCw className={cn(loadingRec && "animate-spin")} />
              </Button>
            </div>
            {recError ? (
              <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
                {recError}{" "}
                <button type="button" className="underline" onClick={() => loadRec(occasion)}>
                  Try again
                </button>
              </div>
            ) : loadingRec && !best ? (
              <div className="grid gap-3">
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-14 w-2/3" />
              </div>
            ) : best ? (
              <>
                <div className="flex items-start gap-4">
                  <p className="flex-1 text-[15px] leading-relaxed">{rec.stylist?.explanation}</p>
                  <MatchRing value={best.match} size={64} />
                </div>
                <PiecesStrip items={best.items} gender={user.gender} />
                <GroomingNote grooming={best.grooming} />
                {(best.notes?.watch || best.notes?.perfume) && (
                  <div className="grid gap-1.5 text-xs text-muted-foreground">
                    {best.notes.watch && (
                      <p className="flex gap-2">
                        <Watch className="size-3.5 shrink-0 text-brand-cyan" /> {best.notes.watch}
                      </p>
                    )}
                    {best.notes.perfume && (
                      <p className="flex gap-2">
                        <Droplets className="size-3.5 shrink-0 text-brand-pink" /> {best.notes.perfume}
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button onClick={wearToday} disabled={busy || today?.plan?.worn}>
                    {busy ? <Spinner /> : <CalendarCheck />} {today?.plan?.worn ? "Logged" : "Wearing this today"}
                  </Button>
                  <Button variant="outline" onClick={() => navigate(`/stylist?occasion=${occasion}`)}>
                    <Sparkles /> More looks
                  </Button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-dashed p-5 text-sm">
                <p className="font-medium">Not enough to build a full look yet</p>
                <p className="mt-1 text-muted-foreground">Add {rec?.missing?.join(", ") || "a top, a bottom and shoes"} and your model will get dressed.</p>
                <Button size="sm" className="mt-3" asChild>
                  <Link to="/add">
                    <Plus /> Add clothes
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={Shirt} label={`items · ${own} your own`} value={itemsLoading ? "–" : items.length} to="/wardrobe" />
        <Stat icon={Watch} label="watches" value={count("watch")} to="/wardrobe?cat=watch" />
        <Stat icon={Droplets} label="perfumes" value={count("perfume")} to="/wardrobe?cat=perfume" />
        <Stat icon={CalendarCheck} label="days planned this week" value={week?.days?.filter((d) => d.plan).length ?? "–"} to="/planner" />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-medium">This week</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/planner">
                Planner <ArrowRight />
              </Link>
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {(week?.days || Array.from({ length: 7 }, () => null)).map((d, i) => {
              if (!d) return <Skeleton key={i} className="h-28 rounded-xl" />;
              const Icon = weatherIcon(d.forecast?.condition);
              return (
                <Link
                  key={d.date}
                  to="/planner"
                  className={cn("flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center text-[11px] transition hover:border-primary/50", d.date === todayISO() && "border-primary/60 bg-primary/5")}
                >
                  <span className="font-medium">{dayLabel(d.date).split(",")[0].replace("Tomorrow", "Tmrw")}</span>
                  <Icon className="size-4 text-brand-cyan" />
                  <span className="tabular-nums text-muted-foreground">{d.forecast ? `${d.forecast.max}°` : "–"}</span>
                  <span className="mt-auto block h-12 w-full">
                    {d.plan ? (
                      <ModelImage ghost profile={user} outfit={d.plan.pieces} size={[96, 96]} alt="Planned outfit" />
                    ) : (
                      <span className="flex h-full items-center justify-center rounded-lg bg-muted/50 text-muted-foreground">
                        <Plus className="size-3.5" />
                      </span>
                    )}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="grid gap-3">
          <Link to="/add" className="rounded-2xl border bg-card p-5 transition hover:border-primary/50">
            <div className="mb-2 flex items-center gap-2">
              <ListChecks className="size-4 text-brand-violet" />
              <h2 className="font-medium">Your wardrobe checklist</h2>
              <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                {covered}/{checklist.length}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {own ? `${own} of your own pieces so far.` : "Only sample pieces so far."} {covered < checklist.length ? "Add the rest so every look is really yours." : "Every category is covered."}
            </p>
            <Progress value={(covered / checklist.length) * 100} className="mt-3" />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {checklist.map((c) => (
                <span key={c.label} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs", c.n ? "border-success/40 text-foreground" : "text-muted-foreground")}>
                  {c.n ? <Check className="size-3 text-success" /> : <Plus className="size-3" />} {c.label}
                  {c.n > 0 && <span className="text-muted-foreground tabular-nums">{c.n}</span>}
                </span>
              ))}
            </div>
          </Link>
          <Link to="/grooming" className="rounded-2xl border bg-card p-5 transition hover:border-primary/50">
            <div className="mb-2 flex items-center gap-2">
              <Scissors className="size-4 text-brand-cyan" />
              <h2 className="font-medium">Hair & beard</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              {user.grooming?.faceShape
                ? `${FACE_SHAPES[user.grooming.faceShape]?.label} face${user.grooming.undertone ? ` · ${user.grooming.undertone} undertone` : ""}. See your top cuts${user.gender === "female" ? "" : " and beards"}.`
                : `Scan your face to find the haircut${user.gender === "female" ? "" : " and beard"} that suits you best.`}
            </p>
          </Link>
        </section>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Recently added</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/wardrobe">
              Wardrobe <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
          {itemsLoading
            ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="size-28 shrink-0 rounded-xl" />)
            : items.slice(0, 10).map((i) => (
                <Link key={i._id} to={`/wardrobe?item=${i._id}`} className="shrink-0">
                  <ItemThumb item={i} gender={user.gender} className="size-28" />
                </Link>
              ))}
          <Link to="/add" className="flex size-28 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed text-xs text-muted-foreground hover:text-foreground">
            <Plus className="size-5" /> Add more
          </Link>
        </div>
      </section>
    </div>
  );
}
