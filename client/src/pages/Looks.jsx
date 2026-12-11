import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Bookmark, CalendarCheck, Link2, Link2Off, Share2, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { OCCASIONS } from "@shared/taxonomy.js";
import { ModelView } from "@/components/model3d/ModelView";
import { myModelOpts } from "@/components/GroomingLengths";
import { PiecesStrip } from "@/components/OutfitCard";
import { EmptyState, MatchRing, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { api } from "@/lib/api";
import { refsOf } from "@/lib/constants";
import { shortDate } from "@/lib/format";

const occasionLabel = (id) => OCCASIONS.find((o) => o.id === id)?.label || id;

export default function Looks() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [looks, setLooks] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setLooks(await api.get("/outfits"));
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patch = (id, p) => setLooks((ls) => ls.map((l) => (l._id === id ? { ...l, ...p } : l)));

  const run = async (id, fn) => {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const share = (look) =>
    run(look._id, async () => {
      const { shareId } = look.shareId ? { shareId: look.shareId } : await api.post(`/outfits/${look._id}/share`);
      patch(look._id, { shareId });
      const url = `${window.location.origin}/look/${shareId}`;
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        await navigator.share({ title: "My StyleSync look", text: "Rate my outfit 👀", url }).catch(() => {});
        return;
      }
      await navigator.clipboard?.writeText(url).catch(() => {});
      toast.success("Share link copied", { description: url });
    });

  return (
    <div>
      <PageHeader
        eyebrow="Saved looks"
        title="Your lookbook"
        description="Looks you saved from the stylist and try-on studio. Share any look with a public link — friends don't need an account."
        actions={
          <Button asChild variant="outline">
            <Link to="/stylist">
              <Sparkles /> Get new looks
            </Link>
          </Button>
        }
      />
      {error ? (
        <EmptyState icon={AlertTriangle} title="Couldn't load your looks" action={<Button onClick={load}>Try again</Button>}>
          {error}
        </EmptyState>
      ) : !looks ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : !looks.length ? (
        <EmptyState
          icon={Bookmark}
          title="No saved looks yet"
          action={
            <Button asChild>
              <Link to="/stylist">
                <Sparkles /> Open the stylist
              </Link>
            </Button>
          }
        >
          Tap Save on any outfit you love and it lands here.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {looks.map((l) => (
            <article key={l._id} className="flex flex-col overflow-hidden rounded-2xl border bg-card">
              <div className="grid grid-cols-[7.5rem_1fr]">
                <div className="stage-glow relative h-60 bg-muted/30">
                  <ModelView profile={user} outfit={l.pieces} opts={myModelOpts(user)} alt={l.name || "Saved look"} />
                </div>
                <div className="flex min-w-0 flex-col gap-2 p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{l.name || occasionLabel(l.occasion)}</p>
                      <p className="text-xs text-muted-foreground">
                        {shortDate(l.createdAt)}
                        {l.weather?.temp != null && ` · ${Math.round(l.weather.temp)}°C`}
                        {l.wornCount ? ` · worn ${l.wornCount}×` : ""}
                      </p>
                    </div>
                    {l.match ? <MatchRing value={l.match} size={40} stroke={4} /> : null}
                  </div>
                  <PiecesStrip items={l.pieces} gender={user.gender} size="size-11" />
                  {l.explanation && <p className="line-clamp-3 text-xs text-muted-foreground">{l.explanation}</p>}
                  {l.missingItems > 0 && <p className="text-xs text-warning">{l.missingItems} piece(s) were removed from your wardrobe.</p>}
                </div>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-1 border-t p-2">
                <Button size="sm" variant="ghost" onClick={() => share(l)} disabled={busy === l._id}>
                  {l.shareId ? <Link2 /> : <Share2 />} {l.shareId ? "Copy link" : "Share"}
                </Button>
                {l.shareId && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Stop sharing"
                    title="Stop sharing"
                    onClick={() =>
                      run(l._id, async () => {
                        await api.del(`/outfits/${l._id}/share`);
                        patch(l._id, { shareId: null });
                        toast.success("Link disabled");
                      })
                    }
                  >
                    <Link2Off />
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    run(l._id, async () => {
                      await api.post(`/outfits/${l._id}/wear`);
                      patch(l._id, { wornCount: (l.wornCount || 0) + 1 });
                      toast.success("Logged as worn today");
                    })
                  }
                  disabled={busy === l._id}
                >
                  <CalendarCheck /> Wore it
                </Button>
                <Button size="sm" variant="ghost" onClick={() => navigate("/try-on", { state: { refs: refsOf(l.pieces), occasion: l.occasion, time: l.time } })}>
                  <Wand2 /> Edit
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="ml-auto text-muted-foreground"
                  aria-label="Delete look"
                  onClick={() =>
                    run(l._id, async () => {
                      await api.del(`/outfits/${l._id}`);
                      setLooks((ls) => ls.filter((x) => x._id !== l._id));
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
