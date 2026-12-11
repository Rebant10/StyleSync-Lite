import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, Lightbulb, SearchX } from "lucide-react";
import { OCCASIONS, itemLabel } from "@shared/taxonomy.js";
import { ModelView } from "@/components/model3d/ModelView";
import { ItemThumb } from "@/components/ItemThumb";
import { EmptyState, Logo, MatchRing, Spinner, WeatherBadge } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { piecesList, SLOT_LABEL } from "@/lib/constants";
import { shortDate } from "@/lib/format";

export default function SharedLook() {
  const { shareId } = useParams();
  const [look, setLook] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.get(`/share/${shareId}`).then(setLook).catch((e) => setError(e));
  }, [shareId]);

  const occasion = OCCASIONS.find((o) => o.id === look?.occasion)?.label;

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link to="/">
          <Logo />
        </Link>
        <Button asChild size="sm">
          <Link to="/signup">Build your wardrobe</Link>
        </Button>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
        {error ? (
          <EmptyState icon={SearchX} title="This look isn't shared any more" action={<Button asChild><Link to="/">Discover StyleSync</Link></Button>} className="mt-10">
            {error.status === 404 ? "The owner may have turned off the link." : error.message}
          </EmptyState>
        ) : !look ? (
          <div className="flex min-h-[60vh] items-center justify-center">
            <Spinner className="size-5 text-muted-foreground" />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-[20rem_1fr]">
            <div className="stage-glow h-[30rem] rounded-3xl border bg-card/50 md:h-[36rem]">
              <ModelView live autoRotate profile={{ gender: look.owner.gender, avatar: look.owner.avatar, grooming: look.owner.grooming }} outfit={look.pieces} alt={`${look.owner.firstName}'s look`} />
            </div>
            <div className="grid content-start gap-5">
              <div className="flex items-start gap-4">
                <div className="flex-1">
                  <p className="text-xs font-medium tracking-wider text-brand-cyan uppercase">{look.owner.firstName}'s look</p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{look.name || occasion || "Styled with StyleSync"}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    {occasion && <span>{occasion}</span>}
                    {look.weather?.temp != null && <WeatherBadge compact weather={{ ...look.weather, city: look.city }} />}
                    <span>{shortDate(look.createdAt)}</span>
                  </div>
                </div>
                {look.match ? <MatchRing value={look.match} size={64} /> : null}
              </div>
              {look.explanation && <p className="leading-relaxed">{look.explanation}</p>}
              <ul className="grid gap-2 sm:grid-cols-2">
                {piecesList(look.pieces).map(([role, item], i) => (
                  <li key={`${role}-${i}`} className="flex items-center gap-3 rounded-xl border bg-card p-2">
                    <ItemThumb item={item} gender={look.owner.gender} className="size-14" />
                    <span className="min-w-0">
                      <span className="block text-[11px] text-muted-foreground uppercase">{SLOT_LABEL[role]}</span>
                      <span className="block truncate text-sm">{itemLabel(item)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {look.tips?.length > 0 && (
                <div className="grid gap-1.5">
                  {look.tips.map((t) => (
                    <p key={t} className="flex gap-2 text-sm text-muted-foreground">
                      <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" /> {t}
                    </p>
                  ))}
                </div>
              )}
              <div className="rounded-2xl border bg-card p-5">
                <p className="font-medium">Get looks like this from your own closet</p>
                <p className="mt-1 text-sm text-muted-foreground">StyleSync dresses a model of you in weather-perfect outfits — with hair, beard, watch and perfume picks.</p>
                <Button asChild className="mt-3">
                  <Link to="/">
                    Try StyleSync free <ArrowRight />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
