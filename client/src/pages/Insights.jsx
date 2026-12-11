import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Brain, Ghost, IndianRupee, Layers, ShoppingBag, Sparkles, ThumbsDown, ThumbsUp, TrendingUp } from "lucide-react";
import { itemLabel } from "@shared/taxonomy.js";
import { ItemThumb } from "@/components/ItemThumb";
import { EmptyState, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { api } from "@/lib/api";
import { inr, relativeDays, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const SIGNAL_LABEL = { like: "Loved a look", dislike: "Passed on a look", save: "Saved a look", wear: "Wore a look" };

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground/80">{hint}</p>}
    </div>
  );
}

function Card({ icon: Icon, title, children, className, action }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5", className)}>
      <div className="mb-4 flex items-center gap-2">
        {Icon && <Icon className="size-4 text-primary" />}
        <h2 className="font-medium">{title}</h2>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function ItemRow({ item, gender, right }) {
  return (
    <li className="flex items-center gap-3">
      <Link to={`/wardrobe?item=${item._id}`}>
        <ItemThumb item={item} gender={gender} className="size-11" />
      </Link>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{itemLabel(item)}</span>
        <span className="block text-xs text-muted-foreground">
          {item.wearCount || 0} wears · last {relativeDays(item.lastWornAt)}
        </span>
      </span>
      {right}
    </li>
  );
}

export default function Insights() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = () => {
    setError(null);
    api.get("/insights").then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, []);

  if (error)
    return (
      <EmptyState icon={AlertTriangle} title="Couldn't load insights" action={<Button onClick={load}>Try again</Button>}>
        {error}
      </EmptyState>
    );
  if (!data)
    return (
      <div className="grid gap-4">
        <Skeleton className="h-10 w-60" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );

  const { totals, taste } = data;
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.count));
  const colorTotal = data.colors.reduce((a, c) => a + c.count, 0) || 1;
  const prefs = taste.weights.filter((w) => !w.core);
  const maxDelta = Math.max(0.2, ...prefs.map((w) => Math.abs(w.delta)));

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Insights" title="How you really dress" description="Wear tracking, cost-per-wear, gaps in your closet and what your personal taste model has learned." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="items" value={totals.items} />
        <Stat label="wardrobe value" value={inr(totals.wardrobeValue)} />
        <Stat label="worn at least once" value={`${totals.utilisation}%`} />
        <Stat label="outfit combinations" value={totals.outfitPotential} />
        <Stat label="total wears logged" value={totals.totalWears} />
        <Stat label="wardrobe complete" value={`${data.completeness}%`} />
      </div>

      <Card icon={Brain} title="Your personal taste model">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
          <div className="grid content-start gap-4">
            <p className="text-sm text-muted-foreground">
              StyleSync runs its own machine-learning model for you: a logistic regression over 18 outfit features (colour harmony, weather fit, palette, layering,
              patterns…). It starts from the stylist's rules and updates with every like, pass, save and wear.
            </p>
            <div className="grid grid-cols-4 gap-2 text-center">
              {["like", "dislike", "save", "wear"].map((k) => (
                <div key={k} className="rounded-xl bg-muted/50 p-2">
                  <p className="text-lg font-semibold tabular-nums">{taste.counts?.[k] || 0}</p>
                  <p className="text-[11px] text-muted-foreground capitalize">{k === "dislike" ? "passes" : `${k}s`}</p>
                </div>
              ))}
            </div>
            {taste.likes.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-success">
                  <ThumbsUp className="size-3.5" /> You lean towards
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {taste.likes.map((l) => (
                    <span key={l.key} className="rounded-full bg-success/12 px-2.5 py-1 text-xs text-success">
                      {l.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {taste.avoids.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-destructive">
                  <ThumbsDown className="size-3.5" /> You tend to skip
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {taste.avoids.map((l) => (
                    <span key={l.key} className="rounded-full bg-destructive/10 px-2.5 py-1 text-xs text-destructive">
                      {l.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {!taste.samples && (
              <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                No feedback yet. Tap <b>Love it</b> or <b>Not me</b> on a few looks in the{" "}
                <Link to="/stylist" className="underline">
                  stylist
                </Link>{" "}
                and watch this change.
              </p>
            )}
            {taste.history?.length > 0 && (
              <ul className="grid gap-1 text-xs text-muted-foreground">
                {taste.history.slice(0, 5).map((h) => (
                  <li key={h.at} className="flex justify-between gap-2">
                    <span>{SIGNAL_LABEL[h.signal] || h.signal}</span>
                    <span className="tabular-nums">
                      model said {h.before}% · {shortDate(h.at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="mb-3 text-xs text-muted-foreground">What the model has learned beyond the rules (left = less of it, right = more of it)</p>
            <div className="grid gap-2">
              {prefs.map((w) => {
                const pct = (Math.abs(w.delta) / maxDelta) * 50;
                return (
                  <div key={w.key} className="grid grid-cols-[9.5rem_1fr_2.5rem] items-center gap-2 text-xs">
                    <span className="truncate text-muted-foreground">{w.label}</span>
                    <div className="relative h-2 rounded-full bg-muted">
                      <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
                      <span
                        className={cn("absolute inset-y-0 rounded-full", w.delta >= 0 ? "left-1/2 bg-success" : "right-1/2 bg-destructive")}
                        style={{ width: `${Math.max(w.delta ? 2 : 0, pct)}%` }}
                      />
                    </div>
                    <span className={cn("text-right tabular-nums", w.delta > 0 ? "text-success" : w.delta < 0 ? "text-destructive" : "text-muted-foreground")}>
                      {w.delta > 0 ? "+" : ""}
                      {w.delta.toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card icon={Layers} title="By category">
          <div className="grid gap-2">
            {data.byCategory.map((c) => (
              <Link key={c.id} to={`/wardrobe?cat=${c.id}`} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-2 text-sm hover:opacity-80">
                <span className="text-muted-foreground">{c.label}</span>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="bg-brand h-full rounded-full" style={{ width: `${(c.count / maxCat) * 100}%` }} />
                </div>
                <span className="text-right tabular-nums">{c.count}</span>
              </Link>
            ))}
          </div>
        </Card>

        <Card icon={Sparkles} title="Your colour palette">
          <div className="flex h-6 overflow-hidden rounded-full border">
            {data.colors.map((c) => (
              <span key={c.name} title={`${c.name}: ${c.count}`} style={{ width: `${(c.count / colorTotal) * 100}%`, background: c.hex }} />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {data.colors.slice(0, 14).map((c) => (
              <span key={c.name} className="inline-flex items-center gap-1.5 text-xs capitalize">
                <span className="size-3 rounded-full border border-foreground/15" style={{ background: c.hex }} />
                {c.name} <span className="text-muted-foreground">{c.count}</span>
              </span>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {Math.round((data.colors.filter((c) => c.neutral).reduce((a, c) => a + c.count, 0) / colorTotal) * 100)}% neutrals — {data.colors.filter((c) => c.neutral).length >= 4 ? "a strong base that mixes easily." : "add a few neutrals (navy, beige, white) to pair with your colours."}
          </p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card icon={TrendingUp} title="Most worn">
          {data.mostWorn.length ? (
            <ul className="grid gap-3">
              {data.mostWorn.map((i) => (
                <ItemRow key={i._id} item={i} gender={user.gender} right={<span className="text-sm font-semibold tabular-nums">{i.wearCount}×</span>} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Log outfits from the dashboard or planner to see your real favourites.</p>
          )}
        </Card>
        <Card icon={Ghost} title="Ghost items">
          {data.ghosts.length ? (
            <>
              <p className="mb-3 text-xs text-muted-foreground">Not worn in a month (or ever). Give them a chance:</p>
              <ul className="grid gap-3">
                {data.ghosts.slice(0, 5).map((i) => (
                  <ItemRow
                    key={i._id}
                    item={i}
                    gender={user.gender}
                    right={
                      <Button size="xs" variant="outline" asChild>
                        <Link to={`/stylist?anchor=${i._id}`}>Style it</Link>
                      </Button>
                    }
                  />
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No ghosts — you wear everything you own. Impressive.</p>
          )}
        </Card>
        <Card icon={IndianRupee} title="Cost per wear">
          {data.costPerWear.length ? (
            <ul className="grid gap-3">
              {data.costPerWear.slice(0, 5).map((i) => (
                <ItemRow key={i._id} item={i} gender={user.gender} right={<span className="text-sm font-semibold tabular-nums">{inr(i.cpw)}</span>} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Add prices to your items and log wears to see what each wear really costs.</p>
          )}
        </Card>
      </div>

      <Card icon={ShoppingBag} title="Smart shopping list">
        {data.gaps.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.gaps.map((g) => (
              <li key={g.title} className="rounded-xl bg-muted/50 p-3">
                <p className="text-sm font-medium">{g.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{g.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Your wardrobe covers every essential. Buy only what you'll love — and check cost-per-wear first.</p>
        )}
      </Card>
    </div>
  );
}
