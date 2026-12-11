import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, CircleDashed, Download, ImageUp, LogOut, Moon, PackageMinus, PackagePlus, Server, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { STYLE_TAGS } from "@shared/taxonomy.js";
import { AvatarCustomizer } from "@/components/AvatarCustomizer";
import { GroomingLengths, lengthsOf, reconcileAvatar } from "@/components/GroomingLengths";
import { ModelView } from "@/components/model3d/ModelView";
import { PageHeader, SizeLabel, Spinner } from "@/components/bits";
import { CityField } from "@/components/CityField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { useTheme } from "@/context/theme";
import { useWardrobe } from "@/context/wardrobe";
import { api, apiOrigin, assetUrl, isNativeApp } from "@/lib/api";
import { heightOf, weightOf } from "@/lib/bodySize";
import { useMediaQuery } from "@/lib/hooks";
import { useInstallPrompt } from "@/lib/pwa";
import { SAMPLE_LOOKS } from "@/lib/samples";
import { cn } from "@/lib/utils";

const FEATURE_LABEL = {
  database: ["Database", (v) => (v === "mongo" ? "MongoDB" : "Local JSON store")],
  geminiStylist: ["Gemini stylist", (v) => (v ? "On" : "Offline stylist")],
  photoTryOn: ["Photo try-on", (v) => (v === "billing" ? "Needs billing on the Gemini key" : v ? "On" : "Needs GEMINI_API_KEY")],
  liveWeather: ["Weather", (v) => (v === "openweather" ? "OpenWeather" : v ? "Open-Meteo (live)" : "Demo cities")],
  images: ["Photo storage", (v) => ({ cloudinary: "Cloudinary", mongodb: "MongoDB", disk: "Local disk" })[v] || "Local disk"],
  emailCodes: ["Email codes", (v) => ({ brevo: "Sent by email (Brevo)", smtp: "Sent by email (SMTP)", off: "Off (sign-up needs no code)" })[v] || "Printed in the server log"],
  googleSignIn: ["Google sign-in", (v) => (v ? "On" : "Needs GOOGLE_CLIENT_ID")],
  vision: ["Photo detection", (v) => (v === "gemini" ? "Gemini" : "Needs GEMINI_API_KEY (colours only)")],
};

function Section({ title, description, children, className }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5", className)}>
      <h2 className="font-medium">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function Profile() {
  const { user, setUser, status, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { items, reload } = useWardrobe();
  const install = useInstallPrompt();
  const navigate = useNavigate();
  const [basics, setBasics] = useState({ name: user.name, homeCity: user.homeCity, gender: user.gender, stylePreference: user.stylePreference || [] });
  const [avatar, setAvatar] = useState(user.avatar || {});
  const [lengths, setLengths] = useState(() => lengthsOf(user));
  const [faceShape, setFaceShape] = useState(user.grooming?.faceShape || "oval");
  const [busy, setBusy] = useState(null);
  const wide = useMediaQuery("(min-width: 1024px)");
  const photoRef = useRef(null);

  useEffect(() => setAvatar(user.avatar || {}), [user.avatar]);
  useEffect(() => setLengths(lengthsOf(user)), [user]);
  useEffect(() => setFaceShape(user.grooming?.faceShape || "oval"), [user.grooming?.faceShape]);

  const changeLengths = (v) => {
    setLengths(v);
    const r = reconcileAvatar(avatar, v, basics.gender);
    if (r.message) {
      setAvatar(r.avatar);
      toast.info(r.message, { id: "reconcile" });
    }
  };

  const run = async (key, fn, ok) => {
    setBusy(key);
    try {
      await fn();
      if (ok) toast.success(ok);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const starterCount = items.filter((i) => i.source === "starter").length;
  const basicsDirty = JSON.stringify(basics) !== JSON.stringify({ name: user.name, homeCity: user.homeCity, gender: user.gender, stylePreference: user.stylePreference || [] });
  const avatarDirty = JSON.stringify(avatar) !== JSON.stringify(user.avatar || {});
  const lengthsDirty = JSON.stringify(lengths) !== JSON.stringify(lengthsOf(user)) || faceShape !== (user.grooming?.faceShape || "oval");
  const modelDirty = avatarDirty || lengthsDirty;
  const modelProfile = { ...user, gender: basics.gender, avatar, grooming: { ...user.grooming, hairType: lengths.hairType, faceShape } };
  const modelOpts = { hairLength: lengths.hairLength, beardLength: lengths.beardLength };
  const cm = heightOf(avatar, basics.gender);
  const kg = weightOf(avatar, basics.gender);
  const resetModel = () => {
    setAvatar(user.avatar || {});
    setLengths(lengthsOf(user));
    setFaceShape(user.grooming?.faceShape || "oval");
  };
  const saveModel = () =>
    run(
      "avatar",
      async () => {
        if (avatarDirty) setUser(await api.put("/auth/avatar", avatar));
        if (lengthsDirty) setUser(await api.put("/auth/grooming", { ...lengths, faceShape }));
      },
      "Your model is updated",
    );
  const recent = {
    top: items.find((i) => i.category?.main === "top"),
    bottom: items.find((i) => i.category?.main === "bottom"),
    footwear: items.find((i) => i.category?.main === "footwear"),
    watch: items.find((i) => i.category?.main === "watch"),
  };
  const previewOutfit = recent.top && recent.bottom ? recent : basics.gender === "female" ? SAMPLE_LOOKS.brunch : SAMPLE_LOOKS.college;

  return (
    <div>
      <PageHeader title="My Model & profile" description="Your model is how StyleSync shows every outfit. Make it look like you." />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-6">
          <Section title="My Model" description="Face shape, skin, height, weight, hair and beard. Scan your face in Hair & Beard for exact recommendations.">
            {!wide && (
              <div className="mb-5 flex justify-center">
                <div className="stage-glow relative h-96 w-full max-w-xs rounded-2xl border bg-muted/30">
                  <ModelView live kind="measure" profile={modelProfile} outfit={previewOutfit} opts={modelOpts} alt="My Model" />
                  <SizeLabel cm={cm} kg={kg} />
                </div>
              </div>
            )}
            <div className="mb-6 grid gap-3 rounded-xl border bg-muted/20 p-4">
              <div>
                <h3 className="text-sm font-medium">Hair & beard right now</h3>
                <p className="text-xs text-muted-foreground">
                  The AI Stylist suggests styling you can do with these lengths, and Hair & Beard says how long each new cut takes to grow.
                </p>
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
              onLengths={(patch) => setLengths((l) => ({ ...l, ...patch }))}
            />
            <div className="sticky bottom-3 z-10 mt-5 flex justify-end gap-2">
              {modelDirty && (
                <Button variant="ghost" onClick={resetModel}>
                  Reset
                </Button>
              )}
              <Button disabled={!modelDirty || busy === "avatar"} onClick={saveModel}>
                {busy === "avatar" && <Spinner />} Save my model
              </Button>
            </div>
          </Section>

          <Section title="Photo try-on model" description="A full-body photo of you, used by the AI photo try-on. Stored privately with your account.">
            <div className="flex flex-wrap items-center gap-4">
              {user.modelPhoto ? (
                <img src={assetUrl(user.modelPhoto)} alt="Your try-on photo" className="h-36 w-24 rounded-xl border object-cover" />
              ) : (
                <div className="flex h-36 w-24 items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">No photo</div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => photoRef.current?.click()} disabled={busy === "photo"}>
                  {busy === "photo" ? <Spinner /> : <ImageUp />} {user.modelPhoto ? "Replace" : "Upload photo"}
                </Button>
                {user.modelPhoto && (
                  <Button variant="ghost" onClick={() => run("photo", async () => setUser(await api.del("/tryon/model-photo")), "Photo removed")}>
                    <Trash2 /> Remove
                  </Button>
                )}
              </div>
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  const fd = new FormData();
                  fd.append("photo", f);
                  run("photo", async () => setUser(await api.post("/tryon/model-photo", fd)), "Saved as your try-on model");
                }}
              />
            </div>
          </Section>

          <Section title="Account">
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="pf-name">Name</Label>
                  <Input id="pf-name" value={basics.name} onChange={(e) => setBasics({ ...basics, name: e.target.value })} />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="pf-city">Home city (for weather)</Label>
                  <CityField id="pf-city" value={basics.homeCity} onChange={(homeCity) => setBasics((b) => ({ ...b, homeCity }))} />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label>Style me as</Label>
                <ToggleGroup type="single" variant="outline" value={basics.gender} onValueChange={(v) => v && setBasics({ ...basics, gender: v })} className="w-full sm:w-96">
                  <ToggleGroupItem value="male" className="flex-1">Men's</ToggleGroupItem>
                  <ToggleGroupItem value="female" className="flex-1">Women's</ToggleGroupItem>
                  <ToggleGroupItem value="other" className="flex-1">Both</ToggleGroupItem>
                </ToggleGroup>
              </div>
              <div className="grid gap-2">
                <Label>Styles you like</Label>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_TAGS.map((t) => {
                    const on = basics.stylePreference.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setBasics({ ...basics, stylePreference: on ? basics.stylePreference.filter((x) => x !== t) : [...basics.stylePreference, t] })}
                        className={cn("rounded-full border px-2.5 py-1 text-xs capitalize", on ? "border-primary bg-primary/12" : "text-muted-foreground")}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{user.email}</p>
              <div className="flex justify-end">
                <Button disabled={!basicsDirty || busy === "basics"} onClick={() => run("basics", async () => setUser(await api.patch("/auth/profile", basics)), "Profile saved")}>
                  {busy === "basics" && <Spinner />} Save profile
                </Button>
              </div>
            </div>
          </Section>

          <Section title="Sample clothes" description="Optional. About 20 sample pieces (with watches and perfumes) to try every feature before your own clothes are in. They're tagged “sample”.">
            <div className="flex flex-wrap items-center gap-3">
              <p className="mr-auto text-sm">{starterCount ? `${starterCount} sample pieces in your wardrobe` : "Your wardrobe has only your own clothes"}</p>
              {starterCount ? (
                <Button
                  variant="outline"
                  onClick={() =>
                    run(
                      "starter",
                      async () => {
                        await api.del("/auth/starter");
                        await reload();
                      },
                      "Sample pieces removed — it's only your clothes now",
                    )
                  }
                  disabled={busy === "starter"}
                >
                  {busy === "starter" ? <Spinner /> : <PackageMinus />} Remove samples
                </Button>
              ) : (
                <Button
                  variant="outline"
                  onClick={() =>
                    run(
                      "starter",
                      async () => {
                        await api.post("/auth/starter");
                        await reload();
                      },
                      "Sample clothes added — remove them here or from Wardrobe anytime",
                    )
                  }
                  disabled={busy === "starter"}
                >
                  {busy === "starter" ? <Spinner /> : <PackagePlus />} Add sample clothes
                </Button>
              )}
            </div>
          </Section>
        </div>

        <aside className="grid content-start gap-4 lg:sticky lg:top-6 lg:self-start">
          {wide && (
            <div className="stage-glow relative h-[30rem] rounded-2xl border bg-card/50">
              <ModelView live kind="measure" profile={modelProfile} outfit={previewOutfit} opts={modelOpts} alt="My Model" />
              <SizeLabel cm={cm} kg={kg} />
            </div>
          )}
          <div className="grid gap-3 rounded-2xl border bg-card p-4">
            <label className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2">
                <Moon className="size-4" /> Dark mode
              </span>
              <Switch checked={theme === "dark"} onCheckedChange={(v) => setTheme(v ? "dark" : "light")} />
            </label>
            {!install.installed && (
              <Button
                variant="outline"
                onClick={async () => {
                  if (install.canPrompt) await install.prompt();
                  else toast.info(install.ios ? "On iPhone: tap Share, then “Add to Home Screen”." : "Open your browser menu and choose “Install app” or “Add to Home screen”.");
                }}
              >
                <Download /> Install StyleSync app
              </Button>
            )}
            {status?.androidApp && !isNativeApp() && (
              <Button variant="outline" asChild>
                <a href="/download/android" download>
                  <Smartphone /> Get the Android app
                </a>
              </Button>
            )}
            {isNativeApp() && (
              <Button variant="outline" onClick={() => navigate("/connect")}>
                <Server /> Server: {apiOrigin().replace(/^https?:\/\//, "")}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={async () => {
                await logout();
                navigate("/", { replace: true });
              }}
            >
              <LogOut /> Sign out
            </Button>
          </div>
          {status && (
            <div className="rounded-2xl border bg-card p-4">
              <h3 className="mb-2 text-sm font-medium">Services</h3>
              <ul className="grid gap-1.5 text-xs">
                {Object.entries(FEATURE_LABEL).map(([k, [label, fmt]]) => (
                  <li key={k} className="flex items-center gap-2">
                    {status[k] && !["off", "billing"].includes(status[k]) ? <Check className="size-3.5 text-success" /> : <CircleDashed className="size-3.5 text-muted-foreground" />}
                    <span className="flex-1">{label}</span>
                    <span className="text-muted-foreground">{fmt(status[k])}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
