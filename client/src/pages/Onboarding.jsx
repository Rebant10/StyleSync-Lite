import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Camera, Check, Shirt } from "lucide-react";
import { toast } from "sonner";
import { STYLE_TAGS } from "@shared/taxonomy.js";
import { AvatarCustomizer } from "@/components/AvatarCustomizer";
import { GroomingLengths, lengthsOf, reconcileAvatar } from "@/components/GroomingLengths";
import { ModelView } from "@/components/model3d/ModelView";
import { Logo, SizeLabel, Spinner } from "@/components/bits";
import { CityField } from "@/components/CityField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api } from "@/lib/api";
import { heightOf, weightOf } from "@/lib/bodySize";
import { firstName } from "@/lib/format";
import { useMediaQuery } from "@/lib/hooks";
import { SAMPLE_LOOKS } from "@/lib/samples";
import { cn } from "@/lib/utils";

const STEPS = ["About you", "My Model", "Your wardrobe"];

export default function Onboarding() {
  const { user, setUser } = useAuth();
  const { items, reload } = useWardrobe();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [basics, setBasics] = useState({
    name: user?.name || "",
    homeCity: user?.homeCity || "",
    gender: user?.gender || "male",
    stylePreference: user?.stylePreference || [],
  });
  const [avatar, setAvatar] = useState(user?.avatar || {});
  const [lengths, setLengths] = useState(() => lengthsOf(user, user?.gender || "male"));
  const [lengthsTouched, setLengthsTouched] = useState(user?.grooming?.hairLength !== undefined);
  const [faceShape, setFaceShape] = useState(user?.grooming?.faceShape || "oval");
  const wide = useMediaQuery("(min-width: 1024px)");

  const preview = { ...user, gender: basics.gender, avatar, grooming: { ...user?.grooming, hairType: lengths.hairType, faceShape } };
  const previewOpts = { hairLength: lengths.hairLength, beardLength: lengths.beardLength };
  const cm = heightOf(avatar, basics.gender);
  const kg = weightOf(avatar, basics.gender);

  const changeLengths = (v) => {
    setLengthsTouched(true);
    setLengths(v);
    const r = reconcileAvatar(avatar, v, basics.gender);
    if (r.message) {
      setAvatar(r.avatar);
      toast.info(r.message, { id: "reconcile" });
    }
  };
  const look = basics.gender === "female" ? SAMPLE_LOOKS.brunch : SAMPLE_LOOKS.college;

  const saveBasics = async () => {
    setBusy(true);
    try {
      setUser(await api.patch("/auth/profile", basics));
      if (!lengthsTouched) setLengths(lengthsOf(null, basics.gender));
      setStep(1);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveAvatar = async () => {
    setBusy(true);
    try {
      await api.put("/auth/avatar", { ...avatar, heightCm: cm, weightKg: kg });
      setUser(await api.put("/auth/grooming", { ...lengths, faceShape }));
      setStep(2);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const samples = items.filter((i) => i.source === "starter").length;

  const finish = async (to, before) => {
    setBusy(true);
    try {
      await before?.();
      setUser(await api.patch("/auth/profile", { onboarded: true }));
      navigate(to, { replace: true });
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };

  const trySamples = () =>
    finish("/stylist", async () => {
      if (samples) return;
      await api.post("/auth/starter");
      await reload();
    });

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <ol className="flex items-center gap-2 text-xs">
          {STEPS.map((s, i) => (
            <li key={s} className={cn("flex items-center gap-1.5", i === step ? "text-foreground" : "text-muted-foreground")}>
              <span className={cn("flex size-5 items-center justify-center rounded-full border text-[10px]", i < step && "border-primary bg-primary text-primary-foreground", i === step && "border-primary")}>
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              <span className="hidden sm:inline">{s}</span>
            </li>
          ))}
        </ol>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 pb-16 sm:px-6 lg:grid-cols-[1fr_18rem]">
        <div className="rounded-2xl border bg-card p-5 sm:p-8">
          {step === 0 && (
            <div className="grid gap-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Hi {firstName(basics.name) || "there"} — let's set you up</h1>
                <p className="mt-1 text-sm text-muted-foreground">Your city powers live-weather outfits. Your style picks nudge the stylist from day one.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="ob-name">Name</Label>
                  <Input id="ob-name" value={basics.name} onChange={(e) => setBasics({ ...basics, name: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ob-city">Home city</Label>
                  <CityField id="ob-city" value={basics.homeCity} onChange={(homeCity) => setBasics((b) => ({ ...b, homeCity }))} autoDetect />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Style me as</Label>
                <ToggleGroup type="single" variant="outline" value={basics.gender} onValueChange={(v) => v && setBasics({ ...basics, gender: v })} className="w-full">
                  <ToggleGroupItem value="male" className="flex-1">Men's</ToggleGroupItem>
                  <ToggleGroupItem value="female" className="flex-1">Women's</ToggleGroupItem>
                  <ToggleGroupItem value="other" className="flex-1">Both</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="grid gap-2">
                <Label>Styles you like</Label>
                <div className="flex flex-wrap gap-2">
                  {STYLE_TAGS.map((t) => {
                    const on = basics.stylePreference.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setBasics({ ...basics, stylePreference: on ? basics.stylePreference.filter((x) => x !== t) : [...basics.stylePreference, t].slice(0, 8) })}
                        className={cn("rounded-full border px-3 py-1 text-sm capitalize transition", on ? "border-primary bg-primary/12 text-foreground" : "text-muted-foreground hover:text-foreground")}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end">
                <Button onClick={saveBasics} disabled={busy}>
                  {busy && <Spinner />} Continue <ArrowRight />
                </Button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid gap-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Create My Model</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  This is the model that wears your outfits. Make it look like you: face shape, skin, height and weight, then your hair and beard as they
                  are today. You can scan your face for exact picks later.
                </p>
              </div>
              {!wide && (
                <div className="stage-glow relative mx-auto h-96 w-full max-w-xs rounded-2xl border bg-muted/30">
                  <ModelView live kind="measure" profile={preview} outfit={look} opts={previewOpts} alt="Your model" />
                  <SizeLabel cm={cm} kg={kg} />
                </div>
              )}
              <div className="grid gap-3 rounded-xl border bg-muted/20 p-4">
                <div>
                  <h2 className="text-sm font-medium">Your hair & beard right now</h2>
                  <p className="text-xs text-muted-foreground">So the stylist only suggests styling you can do today, and says how long new cuts take to grow.</p>
                </div>
                <GroomingLengths gender={basics.gender} value={lengths} onChange={changeLengths} />
              </div>
              <AvatarCustomizer
                gender={basics.gender}
                value={avatar}
                faceShape={faceShape}
                onFaceShape={setFaceShape}
                hairType={lengths.hairType}
                onChange={setAvatar}
                lengths={lengths}
                onLengths={(patch) => {
                  setLengthsTouched(true);
                  setLengths((l) => ({ ...l, ...patch }));
                }}
              />
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  <ArrowLeft /> Back
                </Button>
                <Button onClick={saveAvatar} disabled={busy}>
                  {busy && <Spinner />} Looks like me <ArrowRight />
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Now, your wardrobe</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your wardrobe starts empty and only ever holds what you add. Snap your clothes — several at a time is fine. We detect the type and
                  colours, and you can fix anything in a tap.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={() => finish("/add")} disabled={busy} className="rounded-2xl border p-5 text-left transition hover:border-primary">
                  <Camera className="mb-3 size-6 text-primary" />
                  <p className="font-medium">Add my clothes now</p>
                  <p className="mt-1 text-sm text-muted-foreground">Bulk upload photos or quick-add watches and perfumes without one.</p>
                </button>
                <button type="button" onClick={trySamples} disabled={busy} className="rounded-2xl border p-5 text-left transition hover:border-primary">
                  <Shirt className="mb-3 size-6 text-primary" />
                  <p className="font-medium">Try it with sample clothes</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {samples ? `${samples} sample pieces are in, tagged “sample”.` : "Adds about 20 sample pieces, tagged “sample”."} Remove them from Wardrobe in one tap.
                  </p>
                </button>
              </div>
              <div className="flex justify-between">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  <ArrowLeft /> Back
                </Button>
                <Button variant="outline" onClick={() => finish("/dashboard")} disabled={busy}>
                  Go to dashboard
                </Button>
              </div>
            </div>
          )}
        </div>

        {wide && (
          <div className="stage-glow sticky top-6 relative flex h-[34rem] items-end justify-center rounded-2xl border bg-card/50">
            <ModelView live kind={step === 1 ? "measure" : "full"} profile={preview} outfit={look} opts={step >= 1 ? previewOpts : undefined} alt="Your model" />
            {step === 1 && <SizeLabel cm={cm} kg={kg} />}
          </div>
        )}
      </div>
    </div>
  );
}
