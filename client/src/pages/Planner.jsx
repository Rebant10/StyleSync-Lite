import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CalendarCheck, CloudRain, Sparkles, Trash2, Wand2, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { OCCASIONS } from "@shared/taxonomy.js";
import { ModelImage, ModelView } from "@/components/model3d/ModelView";
import { myModelOpts } from "@/components/GroomingLengths";
import { PiecesStrip } from "@/components/OutfitCard";
import { EmptyState, MatchRing, PageHeader, Spinner, weatherIcon } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { api } from "@/lib/api";
import { refsOf } from "@/lib/constants";
import { dayLabel, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

const occasionForDate = (iso) => ([0, 6].includes(new Date(`${iso}T12:00:00`).getDay()) ? "casual" : "college");
const occasionLabel = (id) => OCCASIONS.find((o) => o.id === id)?.label || id;

function DayCard({ day, user, occasion, onOccasion, busy, onAuto, onWorn, onClear, onEdit }) {
  const { date, forecast, plan } = day;
  const Icon = weatherIcon(forecast?.condition);
  const isPastOrToday = date <= todayISO();
  return (
    <article className={cn("flex flex-col overflow-hidden rounded-2xl border bg-card", date === todayISO() && "ring-1 ring-primary/50")}>
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{dayLabel(date)}</p>
          {forecast ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Icon className="size-3.5 text-brand-cyan" />
              <span className="tabular-nums">
                {forecast.max}° / {forecast.min}°
              </span>
              <span className="truncate capitalize">· {forecast.description}</span>
              {forecast.rainChance >= 40 && (
                <span className="inline-flex items-center gap-0.5 text-brand-cyan">
                  <CloudRain className="size-3" /> {forecast.rainChance}%
                </span>
              )}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">No forecast yet</p>
          )}
        </div>
        {plan?.match ? <MatchRing value={plan.match} size={40} stroke={4} /> : null}
      </header>
      <div className="grid flex-1 grid-cols-[6.5rem_1fr]">
        <div className="stage-glow relative h-52 bg-muted/30">
          {plan ? <ModelView profile={user} outfit={plan.pieces} opts={myModelOpts(user)} alt="Planned look" /> : <ModelImage profile={user} outfit={{}} opts={myModelOpts(user)} className="opacity-35" alt="Nothing planned" />}
        </div>
        <div className="flex min-w-0 flex-col gap-2 p-3">
          {plan ? (
            <>
              <p className="text-xs text-muted-foreground">
                {occasionLabel(plan.occasion)}
                {plan.worn && (
                  <span className="ml-1.5 inline-flex items-center gap-1 text-success">
                    <CalendarCheck className="size-3" /> worn
                  </span>
                )}
              </p>
              <PiecesStrip items={plan.pieces} gender={user.gender} size="size-11" />
              {plan.note && <p className="line-clamp-2 text-xs text-muted-foreground">{plan.note}</p>}
              <div className="mt-auto flex flex-wrap gap-1">
                {isPastOrToday && !plan.worn && (
                  <Button size="xs" onClick={onWorn} disabled={busy}>
                    <CalendarCheck /> Wore it
                  </Button>
                )}
                <Button size="xs" variant="outline" onClick={onAuto} disabled={busy}>
                  {busy ? <Spinner className="size-3" /> : <Sparkles />} Re-pick
                </Button>
                <Button size="xs" variant="ghost" onClick={onEdit}>
                  <Wand2 /> Edit
                </Button>
                <Button size="icon-xs" variant="ghost" onClick={onClear} aria-label="Clear plan" disabled={busy}>
                  <Trash2 />
                </Button>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col justify-center gap-2">
              <p className="text-sm text-muted-foreground">Nothing planned.</p>
              <Select value={occasion} onValueChange={onOccasion}>
                <SelectTrigger size="sm" className="w-full" aria-label="Occasion">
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
              <Button size="sm" onClick={onAuto} disabled={busy}>
                {busy ? <Spinner /> : <Sparkles />} Auto-pick
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Planner() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState({});
  const [occasions, setOccasions] = useState({});
  const [filling, setFilling] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.get("/planner?days=7"));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setPlan = (date, plan) => setData((d) => ({ ...d, days: d.days.map((x) => (x.date === date ? { ...x, plan } : x)) }));
  const occ = (date) => occasions[date] || occasionForDate(date);

  const act = async (date, fn) => {
    setBusy((b) => ({ ...b, [date]: true }));
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy((b) => ({ ...b, [date]: false }));
    }
  };

  const auto = (date, occasion) => act(date, async () => setPlan(date, await api.post(`/planner/${date}/auto`, { occasion: occasion || occ(date) })));

  const fillWeek = async () => {
    setFilling(true);
    let n = 0;
    try {
      for (const d of data.days) {
        if (d.plan) continue;
        setBusy((b) => ({ ...b, [d.date]: true }));
        try {
          setPlan(d.date, await api.post(`/planner/${d.date}/auto`, { occasion: occ(d.date) }));
          n++;
        } catch (e) {
          toast.error(e.message);
          break;
        } finally {
          setBusy((b) => ({ ...b, [d.date]: false }));
        }
      }
      if (n) toast.success(`Planned ${n} day${n > 1 ? "s" : ""} — no top or bottom repeats within 3 days.`);
      else toast.info("Every day is already planned.");
    } finally {
      setFilling(false);
    }
  };

  const planned = data?.days?.filter((d) => d.plan).length || 0;

  return (
    <div>
      <PageHeader
        eyebrow="Planner"
        title="Your week of outfits"
        description={`Planned against the live 7-day forecast for ${data?.city || user.homeCity}. Logging what you wear trains your taste model and powers cost-per-wear.`}
        actions={
          <Button onClick={fillWeek} disabled={!data || filling} className="bg-brand text-[#0b0a12] hover:opacity-90">
            {filling ? <Spinner /> : <WandSparkles />} Auto-plan the week
          </Button>
        }
      />
      {error ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load your planner" action={<Button onClick={load}>Try again</Button>}>
          {error}
        </EmptyState>
      ) : !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-64 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground">
            {planned}/7 days planned · {data.days.filter((d) => d.plan?.worn).length} worn
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.days.map((d) => (
              <DayCard
                key={d.date}
                day={d}
                user={user}
                occasion={occ(d.date)}
                onOccasion={(v) => setOccasions((o) => ({ ...o, [d.date]: v }))}
                busy={busy[d.date]}
                onAuto={() => auto(d.date, d.plan?.occasion)}
                onWorn={() =>
                  act(d.date, async () => {
                    setPlan(d.date, await api.post(`/planner/${d.date}/worn`));
                    toast.success("Logged — wear counts updated");
                  })
                }
                onClear={() =>
                  act(d.date, async () => {
                    await api.del(`/planner/${d.date}`);
                    setPlan(d.date, null);
                  })
                }
                onEdit={() => navigate("/try-on", { state: { refs: refsOf(d.plan.pieces), occasion: d.plan.occasion } })}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
