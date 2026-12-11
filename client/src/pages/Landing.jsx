import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight, Brain, CalendarDays, CloudSun, Droplets, Scissors, Shirt, Smartphone, Sparkles, Wand2, Watch, Camera,
} from "lucide-react";
import { toast } from "sonner";
import { ModelImage, ModelView } from "@/components/model3d/ModelView";
import { Logo, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth";
import { SAMPLE_LOOKS, SAMPLE_PEOPLE } from "@/lib/samples";

const FEATURES = [
  { icon: Wand2, title: "My Model try-on", body: "A lookalike avatar of you — your skin tone, face shape, hair and beard — wears every outfit before you do. Add a photo for an AI try-on." },
  { icon: Sparkles, title: "Weather-aware AI stylist", body: "Live weather for your city, the occasion and colour theory decide the looks. Gemini explains why, with an offline stylist as backup." },
  { icon: Scissors, title: "Hair & beard advisor", body: "A face scan in your browser measures your face shape and undertone, then ranks haircuts and beard styles with what to tell your barber." },
  { icon: Watch, title: "Watches & perfumes", body: "Every look gets the right watch for its formality and a fragrance for the heat and the hour — oud for winter nights, citrus for 38°C." },
  { icon: Brain, title: "Learns your taste", body: "StyleSync trains its own small ML model on your likes, saves and wears, so recommendations get more “you” every day." },
  { icon: CalendarDays, title: "Week planner", body: "Plan outfits against the 7-day forecast, auto-fill a week in one tap, and log what you actually wore." },
  { icon: Camera, title: "Snap your whole closet", body: "Upload a pile of photos at once. Open fashion AI models cut out each garment, detect its type and read colours from the fabric only." },
  { icon: Smartphone, title: "Install as an app", body: "Add StyleSync to your home screen — it opens full-screen, works with your camera and caches your closet offline." },
];

export default function Landing() {
  const { demo } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);

  const tryDemo = async (gender) => {
    setBusy(gender);
    try {
      await demo(gender);
      navigate("/dashboard");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-dvh overflow-x-hidden bg-background">
      <header className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Logo className="mr-auto" />
        <Button variant="ghost" asChild>
          <Link to="/login">Sign in</Link>
        </Button>
        <Button asChild className="hidden sm:inline-flex">
          <Link to="/signup">Create wardrobe</Link>
        </Button>
      </header>

      <section className="relative">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(70%_60%_at_50%_30%,black,transparent)] opacity-60" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
              <span className="size-1.5 rounded-full bg-success" /> StyleSync 2.0 — try-on, grooming, watches & perfumes
            </p>
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              You own everything. <span className="text-gradient">Now actually wear it.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Upload your real closet and StyleSync dresses a model of <em>you</em> in weather-perfect outfits — then picks the haircut, beard,
              watch and perfume to finish the look.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" className="h-11 bg-brand px-5 text-[#0b0a12] hover:opacity-90" onClick={() => tryDemo("male")} disabled={!!busy}>
                {busy === "male" ? <Spinner /> : <Sparkles />} Male demo
              </Button>
              <Button size="lg" variant="outline" className="h-11 px-5" onClick={() => tryDemo("female")} disabled={!!busy}>
                {busy === "female" ? <Spinner /> : <Sparkles />} Female demo
              </Button>
              <Button size="lg" variant="ghost" className="h-11 px-4" asChild>
                <Link to="/signup">
                  Build my wardrobe <ArrowRight />
                </Link>
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Demo accounts come with a starter wardrobe so every feature works instantly.</p>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="stage-glow relative grid aspect-[5/4] grid-cols-2 items-end rounded-[2rem] border bg-card/50 px-4 pt-6 backdrop-blur">
              <div className="animate-float h-full" style={{ animationDelay: "-2s" }}>
                <ModelView profile={SAMPLE_PEOPLE.male} outfit={SAMPLE_LOOKS.interview} alt="Male model in an interview look" />
              </div>
              <div className="animate-float h-full">
                <ModelView profile={SAMPLE_PEOPLE.female} outfit={SAMPLE_LOOKS.festive} alt="Female model in a festive saree look" />
              </div>
              <div className="glass absolute top-6 -left-2 rounded-xl border px-3 py-2 text-xs shadow-lg sm:-left-6">
                <p className="font-semibold text-success">94% match</p>
                <p className="text-muted-foreground">Interview · 24°C clear</p>
              </div>
              <div className="glass absolute top-1/2 -right-2 max-w-[11rem] rounded-xl border px-3 py-2 text-xs shadow-lg sm:-right-6">
                <p className="flex items-center gap-1 font-medium">
                  <Droplets className="size-3 text-brand-pink" /> Amber oud tonight
                </p>
                <p className="text-muted-foreground">Rich and warm for a festive evening.</p>
              </div>
              <div className="glass absolute bottom-6 left-4 rounded-xl border px-3 py-2 text-xs shadow-lg">
                <p className="flex items-center gap-1 font-medium">
                  <Scissors className="size-3 text-brand-cyan" /> Oval face → modern quiff
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Everything your wardrobe was missing</h2>
          <p className="mt-2 text-muted-foreground">Style learning, outfit planning, sharing, wardrobe analytics, a mobile app and try-on — all in one place.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border bg-card p-5 transition hover:border-brand-cyan/40">
              <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-primary/10">
                <Icon className="size-5 text-primary" />
              </div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="grid items-center gap-8 overflow-hidden rounded-3xl border bg-card p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr]">
          <div className="flex h-72 items-end justify-center gap-2">
            {[
              [SAMPLE_PEOPLE.female, SAMPLE_LOOKS.brunch],
              [{ ...SAMPLE_PEOPLE.male, avatar: { ...SAMPLE_PEOPLE.male.avatar, hairStyle: "curtains", beardStyle: "stubble" } }, SAMPLE_LOOKS.college],
              [{ ...SAMPLE_PEOPLE.male, avatar: { ...SAMPLE_PEOPLE.male.avatar, skinTone: "#9c6440", hairStyle: "side-part", beardStyle: "full" } }, SAMPLE_LOOKS.wedding],
            ].map(([p, o], i) => (
              <div key={i} className="h-full w-1/3">
                <ModelImage profile={p} outfit={o} alt="Model wearing a StyleSync look" />
              </div>
            ))}
          </div>
          <div>
            <p className="mb-2 text-xs font-medium tracking-wider text-brand-cyan uppercase">Three layers of intelligence</p>
            <h2 className="text-2xl font-semibold tracking-tight">Our own engine, with Gemini on top</h2>
            <ul className="mt-5 space-y-4 text-sm">
              <li className="flex gap-3">
                <Shirt className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <b className="font-medium">Outfit engine</b> — colour harmony in Lab space, occasion and weather rules, and formality balance score every
                  combination in your closet.
                </span>
              </li>
              <li className="flex gap-3">
                <Brain className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <b className="font-medium">Personal taste model</b> — a logistic-regression model trained live on your feedback, so the ranking is yours alone.
                </span>
              </li>
              <li className="flex gap-3">
                <CloudSun className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <b className="font-medium">Gemini</b> — finds every piece in your photos, explains the pick and writes tips. The outfit engine and
                  taste model run on this server.
                </span>
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => tryDemo("female")} disabled={!!busy}>
                Explore the demo <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo />
          <p>Your wardrobe, styled by AI.</p>
        </div>
      </footer>
    </div>
  );
}
