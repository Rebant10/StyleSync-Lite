import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Brain, Lightbulb, MapPin, Moon, Plus, RefreshCw, Sparkles, Sun, Umbrella, X } from "lucide-react";
import { toast } from "sonner";
import { OCCASIONS, itemLabel } from "@shared/taxonomy.js";
import { ItemThumb } from "@/components/ItemThumb";
import { OutfitCard } from "@/components/OutfitCard";
import { EmptyState, PageHeader, WeatherBadge } from "@/components/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api, qs } from "@/lib/api";
import { refsOf } from "@/lib/constants";
import { dayLabel, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function Stylist() {
  const { user } = useAuth();
  const { byId } = useWardrobe();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const occasion = params.get("occasion") || "college";
  const time = params.get("time") || (new Date().getHours() >= 17 ? "evening" : "day");
  const date = params.get("date") || todayISO();
  const anchor = params.get("anchor");
  const [city, setCity] = useState(params.get("city") || user.homeCity || "");
  const [cityInput, setCityInput] = useState(city);
  const cityParam = params.get("city");
  useEffect(() => {
    if (cityParam || !user.homeCity) return;
    setCity(user.homeCity);
    setCityInput(user.homeCity);
  }, [cityParam, user.homeCity]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [saved, setSaved] = useState({});
  const [busyKey, setBusyKey] = useState(null);
  const reqId = useRef(0);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => todayISO(new Date(Date.now() + i * 86400000))), []);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/outfits/recommend${qs({ occasion, time, city, anchor, limit: 4, date: date !== todayISO() ? date : undefined })}`);
      if (id !== reqId.current) return;
      setData(res);
      setFeedback({});
      setSaved({});
    } catch (e) {
      if (id === reqId.current) setError(e.message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [occasion, time, city, anchor, date]);

  useEffect(() => {
    load();
  }, [load]);

  const payload = (o) => ({ items: refsOf(o.items), occasion, time, city });

  const sendFeedback = async (o, signal) => {
    setBusyKey(o.key);
    try {
      const res = await api.post("/outfits/feedback", { ...payload(o), signal });
      setFeedback((f) => ({ ...f, [o.key]: signal }));
      toast.success(signal === "like" ? "Noted — more looks like this" : "Got it — fewer looks like this", {
        description: `Your taste model now rates this look ${res.after}% (was ${res.before}%) · ${res.samples} lessons learned`,
        icon: <Brain className="size-4" />,
      });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const save = async (o) => {
    setBusyKey(o.key);
    try {
      await api.post("/outfits", {
        ...payload(o),
        weather: data.weather,
        explanation: o === best ? data.stylist?.explanation : o.reasons?.join(" "),
        tips: data.stylist?.tips || [],
        match: o.match,
        source: "stylist",
      });
      setSaved((s) => ({ ...s, [o.key]: true }));
      toast.success("Saved to your looks", { action: { label: "View", onClick: () => navigate("/looks") } });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyKey(null);
    }
  };

  const outfits = data?.outfits || [];
  const bestIndex = data?.stylist?.bestIndex ?? 0;
  const best = outfits[bestIndex];
  const reasonFor = (i) => data?.stylist?.rankings?.find((r) => r.index === i)?.reason;
  const anchorItem = anchor ? byId.get(anchor) : null;

  return (
    <div>
      <PageHeader
        eyebrow="AI Stylist"
        title="What should I wear?"
        description="Looks built only from your wardrobe, scored for colour, occasion and live weather — then ranked by your own taste model."
        actions={
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={cn(loading && "animate-spin")} /> Restyle
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 rounded-2xl border bg-card p-4">
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {OCCASIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setParam("occasion", o.id)}
              className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm transition", occasion === o.id ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" variant="outline" size="sm" value={time} onValueChange={(v) => v && setParam("time", v)}>
            <ToggleGroupItem value="day">
              <Sun /> Day
            </ToggleGroupItem>
            <ToggleGroupItem value="evening">
              <Moon /> Evening
            </ToggleGroupItem>
          </ToggleGroup>
          <div className="flex gap-1 overflow-x-auto scrollbar-none">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setParam("date", d === todayISO() ? null : d)}
                className={cn("shrink-0 rounded-lg border px-2 py-1 text-xs transition", date === d ? "border-primary bg-primary/12" : "text-muted-foreground hover:text-foreground")}
              >
                {dayLabel(d).split(",")[0]}
              </button>
            ))}
          </div>
          <form
            className="ml-auto flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              setCity(cityInput.trim() || user.homeCity || "");
            }}
          >
            <div className="relative">
              <MapPin className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={cityInput} onChange={(e) => setCityInput(e.target.value)} onBlur={() => cityInput.trim() && setCity(cityInput.trim())} className="h-8 w-36 pl-7" aria-label="City" placeholder="Your city" />
            </div>
          </form>
        </div>
        {anchor && (
          <div className="flex items-center gap-3 rounded-xl bg-primary/8 p-2 text-sm">
            {anchorItem && <ItemThumb item={anchorItem} gender={user.gender} className="size-10" />}
            <span className="flex-1">
              Styling around <b className="font-medium">{anchorItem ? itemLabel(anchorItem) : "your chosen piece"}</b>
            </span>
            <Button size="icon-sm" variant="ghost" onClick={() => setParam("anchor", null)} aria-label="Stop styling around this piece">
              <X />
            </Button>
          </div>
        )}
      </div>

      {error ? (
        <EmptyState icon={AlertTriangle} title="The stylist hit a snag" action={<Button onClick={load}>Try again</Button>}>
          {error}
        </EmptyState>
      ) : loading && !data ? (
        <div className="grid gap-4">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      ) : !outfits.length ? (
        <EmptyState
          icon={Sparkles}
          title="Not enough to build a look"
          action={
            <Button asChild>
              <Link to="/add">
                <Plus /> Add {data?.missing?.join(", ") || "clothes"}
              </Link>
            </Button>
          }
        >
          {data?.missing?.length ? `Your wardrobe needs at least one ${data.missing.join(", ")} for complete outfits.` : "Try a different occasion or add more pieces."}
        </EmptyState>
      ) : (
        <div className={cn("grid gap-5 transition-opacity", loading && "pointer-events-none opacity-60")}>
          <section className="relative overflow-hidden rounded-2xl border bg-card p-5">
            <div className="bg-brand absolute inset-x-0 top-0 h-0.5" />
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                <Sparkles /> {data.stylist?.engine === "gemini" ? "Gemini stylist" : "StyleSync stylist"}
              </Badge>
              <WeatherBadge weather={data.weather} />
              <span className="text-xs text-muted-foreground">
                {data.considered} combinations scored from {data.wardrobeSize} items
              </span>
            </div>
            <p className="text-[15px] leading-relaxed">{data.stylist?.explanation}</p>
            {(data.stylist?.tips?.length > 0 || data.stylist?.weatherAlternative) && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {data.stylist.tips?.map((t) => (
                  <p key={t} className="flex gap-2 text-sm text-muted-foreground">
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" /> {t}
                  </p>
                ))}
                {data.stylist.weatherAlternative && (
                  <p className="flex gap-2 text-sm text-muted-foreground">
                    <Umbrella className="mt-0.5 size-4 shrink-0 text-brand-cyan" /> {data.stylist.weatherAlternative}
                  </p>
                )}
              </div>
            )}
          </section>

          {outfits.map((o, i) => (
            <OutfitCard
              key={o.key}
              outfit={o}
              index={i}
              best={i === bestIndex}
              rankingReason={reasonFor(i)}
              profile={user}
              feedback={feedback[o.key]}
              saved={saved[o.key]}
              busy={busyKey === o.key}
              onLike={() => sendFeedback(o, "like")}
              onDislike={() => sendFeedback(o, "dislike")}
              onSave={() => save(o)}
              onTryOn={() => navigate("/try-on", { state: { refs: refsOf(o.items), occasion, time } })}
              onPickItem={(item) => item._id && navigate(`/wardrobe?item=${item._id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
