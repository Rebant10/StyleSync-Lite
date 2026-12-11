import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Clock, Eye, ImageUp, KeyRound, Loader2, Palette, RotateCcw, ScanFace, Scissors, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { colorHex } from "@shared/colors.js";
import {
  BEARD_FADES, BEARD_STYLES, beardLengthInfo, FACE_SHAPES, FACE_SHAPE_IDS, GROWTH, HAIR_FADES, HAIR_STYLES, hairFade, hairLengthInfo, LENGTH_PLANS, lengthFit, lengthFor,
  rangeLabel, UNDERTONE_PALETTES, recommendGrooming,
} from "@shared/grooming.js";
import { GroomingLengths, lengthsOf } from "@/components/GroomingLengths";
import { ModelImage, ModelView } from "@/components/model3d/ModelView";
import { PageHeader, Spinner } from "@/components/bits";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { useWardrobe } from "@/context/wardrobe";
import { api, assetUrl } from "@/lib/api";
import { FACE_OVAL, preloadFaceModel, scanImage, scanVideo } from "@/lib/faceScan";
import { cn } from "@/lib/utils";

function drawOverlay(canvas, landmarks, { mirror = false, progress = 1 } = {}) {
  if (!canvas || !landmarks) return;
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  const X = (p) => (mirror ? 1 - p.x : p.x) * w;
  ctx.lineWidth = Math.max(2, w / 260);
  ctx.strokeStyle = "rgba(110, 220, 255, 0.9)";
  ctx.beginPath();
  FACE_OVAL.forEach((i, k) => {
    const p = landmarks[i];
    if (k === 0) ctx.moveTo(X(p), p.y * h);
    else ctx.lineTo(X(p), p.y * h);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 120, 190, 0.85)";
  for (let i = 0; i < landmarks.length; i += 7) {
    const p = landmarks[i];
    ctx.beginPath();
    ctx.arc(X(p), p.y * h, Math.max(1.2, w / 500), 0, Math.PI * 2);
    ctx.fill();
  }
  if (progress < 1) {
    ctx.fillStyle = "rgba(110, 220, 255, 0.9)";
    ctx.fillRect(0, h - 6, w * progress, 6);
  }
}

function FaceScan({ onResult }) {
  const [phase, setPhase] = useState("idle");
  const [error, setError] = useState(null);
  const [imgUrl, setImgUrl] = useState(null);
  const [aspect, setAspect] = useState(4 / 3);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };
  useEffect(() => () => stop(), []);
  useEffect(() => () => imgUrl?.startsWith("blob:") && URL.revokeObjectURL(imgUrl), [imgUrl]);

  const startCamera = async () => {
    setError(null);
    setImgUrl(null);
    canvasRef.current?.getContext("2d").clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
      streamRef.current = stream;
      setPhase("camera");
      requestAnimationFrame(() => {
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = stream;
        v.onloadedmetadata = () => v.videoWidth && setAspect(v.videoWidth / v.videoHeight);
        v.play().catch(() => {});
      });
      preloadFaceModel().catch(() => {});
    } catch {
      setError("Camera access was blocked. Allow camera access in your browser, or upload a selfie instead.");
    }
  };

  const scanLive = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    setPhase("scanning");
    setError(null);
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    try {
      const res = await scanVideo(video, { onFrame: (lm, p) => drawOverlay(canvas, lm, { mirror: true, progress: p }) });
      const still = document.createElement("canvas");
      still.width = video.videoWidth;
      still.height = video.videoHeight;
      const sctx = still.getContext("2d");
      sctx.translate(still.width, 0);
      sctx.scale(-1, 1);
      sctx.drawImage(video, 0, 0);
      setImgUrl(still.toDataURL("image/jpeg", 0.85));
      drawOverlay(canvas, res.landmarks, { mirror: true });
      stop();
      setPhase("done");
      onResult(res);
    } catch (e) {
      setError(e.message || "The face model couldn't load. Check your connection, or pick your face shape manually.");
      setPhase("camera");
    }
  };

  const scanFile = async (file) => {
    stop();
    setError(null);
    const url = URL.createObjectURL(file);
    setPhase("scanning");
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      setAspect(img.naturalWidth / img.naturalHeight);
      setImgUrl(url);
      const canvas = canvasRef.current;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
      const res = await scanImage(img);
      drawOverlay(canvas, res.landmarks);
      setPhase("done");
      onResult(res, file);
    } catch (e) {
      setError(e.message || "The face model couldn't load. Check your connection, or pick your face shape manually.");
      setPhase("idle");
    }
  };

  const live = !imgUrl && (phase === "camera" || phase === "scanning");
  return (
    <div className="grid gap-3">
      <div className="relative mx-auto max-h-[28rem] w-full overflow-hidden rounded-2xl border bg-muted/40" style={{ aspectRatio: aspect, maxWidth: `calc(28rem * ${aspect})` }}>
        {imgUrl && <img src={imgUrl} alt="Your selfie" className="absolute inset-0 h-full w-full" />}
        <video ref={videoRef} playsInline muted className={cn("absolute inset-0 h-full w-full -scale-x-100", !live && "hidden")} />
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        {phase === "idle" && !imgUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
            <ScanFace className="size-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Your photo is analysed right here in your browser and never uploaded.</p>
          </div>
        )}
        {phase === "scanning" && (
          <div className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-background/80 px-3 py-1 text-xs backdrop-blur">
            <Loader2 className="size-3.5 animate-spin" /> Measuring 478 face points…
          </div>
        )}
        {phase === "camera" && (
          <div className="pointer-events-none absolute inset-[18%_28%] rounded-[50%] border-2 border-dashed border-white/50" />
        )}
      </div>
      {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {phase === "camera" ? (
          <Button onClick={scanLive}>
            <ScanFace /> Scan my face
          </Button>
        ) : (
          <Button onClick={startCamera} disabled={phase === "scanning"}>
            <Camera /> {phase === "done" ? "Scan again" : "Use camera"}
          </Button>
        )}
        <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={phase === "scanning"}>
          <ImageUp /> Upload selfie
        </Button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && scanFile(e.target.files[0]), (e.target.value = ""))} />
      </div>
    </div>
  );
}

function ReadyBadge({ s }) {
  if (s.ready === null || s.ready === undefined) return null;
  return s.ready ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
      <Check className="size-3" /> Ready now
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">
      <Clock className="size-3" /> Grow ~{s.weeks >= 8 ? `${Math.round(s.weeks / 4.3)} mo` : `${s.weeks} wk`}
    </span>
  );
}

function Reasons({ list }) {
  if (!list?.length) return null;
  return (
    <ul className="flex flex-wrap gap-1">
      {list.map((r) => (
        <li key={r.text} className={cn("rounded-full px-2 py-0.5 text-[11px]", r.good ? "bg-success/12 text-success" : "bg-muted text-muted-foreground")}>
          {r.good ? "✓ " : "· "}
          {r.text}
        </li>
      ))}
    </ul>
  );
}

function StyleCard({ s, rank, kind, profile, applied, onApply, onPreview, busy }) {
  const avatar = kind === "hair" ? { hairStyle: s.id, hairFade: undefined } : { beardStyle: s.id, beardFade: undefined };
  const fade = kind === "hair" && s.defaultFade && s.defaultFade !== "none" ? hairFade(s.defaultFade) : null;
  return (
    <div className={cn("flex flex-col overflow-hidden rounded-2xl border bg-card", rank === 0 && "ring-1 ring-brand-cyan/50")}>
      <div className="stage-glow relative aspect-[5/4] bg-muted/30">
        <ModelImage
          kind="head"
          size={[320, 256]}
          profile={{ ...profile, gender: kind === "hair" ? s.gender : "male", avatar: { ...profile.avatar, ...avatar } }}
          outfit={{}}
          alt={s.name}
          azimuth={0.35}
        />
        <span className={cn("absolute top-2 right-2 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", s.score >= 0.85 ? "bg-success/20 text-success" : s.score >= 0.7 ? "bg-brand-cyan/15 text-brand-cyan" : "bg-muted text-muted-foreground")}>
          {Math.round(s.score * 100)}%
        </span>
        {rank === 0 && (
          <Badge className="absolute top-2 left-2 bg-brand text-[#0b0a12]">
            <Sparkles /> Best for you
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium">{s.name}</h3>
          <span className="shrink-0 text-[11px] text-muted-foreground capitalize">{s.maintenance} upkeep</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ReadyBadge s={s} />
          <span className="text-[11px] text-muted-foreground">{rangeLabel(s, kind)}</span>
          {fade && <span className="text-[11px] text-muted-foreground">· usually with a {fade.label.toLowerCase()}</span>}
        </div>
        {s.note && s.lengthStatus !== "now" && <p className="text-xs text-muted-foreground">{s.note}</p>}
        <Reasons list={s.reasons} />
        <p className="text-sm text-muted-foreground">{s.why}</p>
        <p className="rounded-lg bg-muted/60 p-2 text-xs">
          <span className="font-medium">Tell your {kind === "hair" ? "barber/stylist" : "barber"}:</span> {s.ask}
        </p>
        {s.products && <p className="text-xs text-muted-foreground">Products: {s.products}</p>}
        <div className="mt-auto flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={onPreview} className="flex-1">
            <Eye /> Preview lengths
          </Button>
          <Button size="sm" variant={applied ? "secondary" : "outline"} className="flex-1" onClick={onApply} disabled={applied || busy}>
            {applied ? <Check /> : <Wand2 />} {applied ? "On my model" : "Apply"}
          </Button>
        </div>
      </div>
    </div>
  );
}

const naturalCm = (h) => Math.max(h?.r?.top || 0, h?.r?.sides || 0, h?.r?.back || 0) || 6;

function growthNote(target, now, perWeek, unit) {
  const d = Math.round((target - now) * 10) / 10;
  if (Math.abs(d) < (unit === "cm" ? 0.3 : 1)) return "Your length right now";
  if (d < 0) return `A ${Math.abs(d)} ${unit} trim from today`;
  const weeks = Math.max(1, Math.ceil(d / perWeek));
  return `About ${weeks >= 8 ? `${Math.round(weeks / 4.3)} months` : `${weeks} week${weeks === 1 ? "" : "s"}`} of growth (+${d} ${unit})`;
}

function FadeSelect({ label, list, value, onChange, disabled, note }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="w-full">
          <SelectValue>{list.find((f) => f.id === value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {list.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              <span className="flex flex-col items-start">
                <span>{f.label}</span>
                <span className="text-[11px] text-muted-foreground">{f.hint}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {note && <p className="text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** The model at any hair and beard length, so you can see a cut longer or shorter before committing. */
function LengthPreview({ user, profile, lengths, pick, setPick, hairPool, beardPool, onApply, applying }) {
  const female = user.gender === "female";
  const [hairLen, setHairLen] = useState(lengths.hairLength);
  const [beardLen, setBeardLen] = useState(lengths.beardLength);
  const [shown, setShown] = useState({ hairLen, beardLen });
  useEffect(() => {
    const t = setTimeout(() => setShown({ hairLen, beardLen }), 160);
    return () => clearTimeout(t);
  }, [hairLen, beardLen]);
  useEffect(() => {
    if (pick.reset) {
      const h = HAIR_STYLES.find((x) => x.id === pick.hairStyle);
      if (pick.reset === "hair" && h) setHairLen(Math.round(lengthFor(h, lengths.hairLength) * 2) / 2);
      const b = BEARD_STYLES.find((x) => x.id === pick.beardStyle);
      if (pick.reset === "beard" && b) setBeardLen(Math.round(lengthFor(b, lengths.beardLength)));
    }
  }, [pick, lengths.hairLength, lengths.beardLength]);
  const hs = HAIR_STYLES.find((x) => x.id === pick.hairStyle);
  const bs = BEARD_STYLES.find((x) => x.id === pick.beardStyle);
  const hFade = hs?.fadeable ? pick.hairFade || hs.defaultFade : "none";
  const bFade = bs?.fadeable ? pick.beardFade || "none" : "none";
  const opts = { hairStyle: pick.hairStyle, hairLength: shown.hairLen, hairFade: hFade, beardStyle: female ? "none" : pick.beardStyle, beardLength: shown.beardLen, beardFade: bFade };
  const hairFit = hs ? lengthFit(hs, hairLen, "hair") : {};
  const beardFit = bs ? lengthFit(bs, beardLen, "beard") : {};
  const onModel = user.avatar?.hairStyle === pick.hairStyle && (user.avatar?.hairFade || hs?.defaultFade || "none") === hFade &&
    (female || ((user.avatar?.beardStyle || "none") === pick.beardStyle && (user.avatar?.beardFade || "none") === bFade));
  const reset = () => {
    setHairLen(lengths.hairLength);
    setBeardLen(lengths.beardLength);
  };
  return (
    <section id="length-preview" className="scroll-mt-6 overflow-hidden rounded-2xl border bg-card">
      <div className="grid md:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="stage-glow relative h-[22rem] bg-muted/30 md:h-auto md:min-h-[26rem]">
          <ModelView live kind="bust" profile={profile} outfit={{}} opts={opts} alt="Your model at the chosen length" />
        </div>
        <div className="grid content-start gap-5 p-5">
          <div>
            <h2 className="flex items-center gap-2 font-medium">
              <Eye className="size-4 text-brand-cyan" /> Longer or shorter?
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">Drag to see your model with more or less length. Rotate the model to check the sides and back.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label className="text-xs text-muted-foreground">Haircut</Label>
              <Select value={pick.hairStyle} onValueChange={(v) => setPick({ ...pick, hairStyle: v, hairFade: undefined, reset: "hair" })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {hairPool.map((h) => (
                    <SelectItem key={h.id} value={h.id}>
                      {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!female && (
              <div className="grid gap-1.5">
                <Label className="text-xs text-muted-foreground">Beard</Label>
                <Select value={pick.beardStyle} onValueChange={(v) => setPick({ ...pick, beardStyle: v, beardFade: undefined, reset: "beard" })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {beardPool.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <FadeSelect
              label="Hair fade"
              list={HAIR_FADES}
              value={hFade}
              disabled={!hs?.fadeable}
              onChange={(v) => setPick({ ...pick, hairFade: v })}
              note={hs && !hs.fadeable ? `${hs.name} keeps length on the sides, so it isn't faded.` : hairFade(hFade).hint}
            />
            {!female && (
              <FadeSelect
                label="Beard fade"
                list={BEARD_FADES}
                value={bFade}
                disabled={!bs?.fadeable}
                onChange={(v) => setPick({ ...pick, beardFade: v })}
                note={bs && !bs.fadeable ? (bs.id === "none" ? "Pick a beard to fade it." : `${bs.name} has no sideburns or cheeks to fade.`) : BEARD_FADES.find((f) => f.id === bFade)?.hint}
              />
            )}
          </div>
          <div className="grid gap-2">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium">Hair length</span>
              <span>
                {hairLengthInfo(hairLen).label} <span className="text-muted-foreground">· {hairLen} cm</span>
              </span>
            </div>
            <Slider min={0.5} max={60} step={0.5} value={[hairLen]} onValueChange={([v]) => setHairLen(v)} aria-label="Hair length" />
            <p className="text-xs text-muted-foreground">
              {growthNote(hairLen, lengths.hairLength, GROWTH.hairCmPerWeek, "cm")}
              {hs && hairFit.status === "grow" && ` · ${hs.name} needs ${rangeLabel(hs, "hair")} to look right`}
              {hs && hairFit.status === "trim" && ` · at this length it has grown out of a ${hs.name.toLowerCase()} (${rangeLabel(hs, "hair")})`}
              {hs && hairFit.status === "now" && ` · ${hs.name} works at ${rangeLabel(hs, "hair")}, styled at ${naturalCm(hs)} cm in the catalogue`}
            </p>
          </div>
          {!female && (
            <div className="grid gap-2">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">Beard length</span>
                <span>
                  {beardLengthInfo(beardLen).label} <span className="text-muted-foreground">· {beardLen} mm</span>
                </span>
              </div>
              <Slider min={0} max={100} step={1} value={[beardLen]} onValueChange={([v]) => setBeardLen(v)} aria-label="Beard length" />
              <p className="text-xs text-muted-foreground">
                {growthNote(beardLen, lengths.beardLength, GROWTH.beardMmPerWeek, "mm")}
                {bs && bs.id !== "none" && beardFit.status === "grow" && ` · a ${bs.name.toLowerCase()} needs ${rangeLabel(bs, "beard")}`}
                {bs && bs.id !== "none" && beardFit.status === "trim" && ` · at ${beardLen} mm it's no longer a ${bs.name.toLowerCase()} (${rangeLabel(bs, "beard")})`}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={onModel || !!applying}
              onClick={() =>
                onApply(
                  {
                    hairStyle: pick.hairStyle,
                    hairName: hs?.name,
                    hairFade: hFade,
                    ...(!female && { beardStyle: pick.beardStyle, beardName: bs?.name, beardFade: bFade }),
                  },
                  hs?.name || "Style",
                )
              }
            >
              {onModel ? <Check /> : <Wand2 />} {onModel ? "On my model" : "Put this on my model"}
            </Button>
            <Button size="sm" variant="outline" onClick={reset}>
              <RotateCcw /> Back to my length now
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setHairLen((v) => Math.min(60, Math.round((v + GROWTH.hairCmPerWeek * 13) * 2) / 2))}>
              +3 months
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setHairLen((v) => Math.min(60, Math.round((v + GROWTH.hairCmPerWeek * 26) * 2) / 2))}>
              +6 months
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function AiHairPreview({ profile, hair, beards }) {
  const [status, setStatus] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [hairId, setHairId] = useState(hair[0]?.id);
  const [beardId, setBeardId] = useState(beards[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  useEffect(() => {
    api.get("/tryon/status").then(setStatus).catch(() => setStatus({ photo: false }));
  }, []);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("photo", photo);
      if (hairId) fd.append("hairStyle", hairId);
      if (beardId) fd.append("beardStyle", beardId);
      if (profile.avatar?.hairColor) fd.append("hairColor", profile.avatar.hairColor);
      setRes(await api.post("/tryon/hair", fd));
    } catch (e) {
      if (e.code === "GEMINI_BILLING") setStatus((s) => ({ ...s, photo: false, reason: "billing" }));
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="flex items-center gap-2 font-medium">
        <Wand2 className="size-4 text-brand-pink" /> See it on your real photo
      </h2>
      {status && !status.photo ? (
        <div className="mt-3 flex gap-3 rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">
          <KeyRound className="mt-0.5 size-4 shrink-0 text-warning" />
          {status.reason === "billing" ? (
            <p>
              The photo hair preview uses Google Gemini's image model, which has no free quota. Turn on billing for the Gemini key in Google AI Studio to switch it on. Your
              model above already shows each style on a face like yours.
            </p>
          ) : (
            <p>
              The photo hair preview uses Google Gemini's image model. Add a <code className="rounded bg-muted px-1">GEMINI_API_KEY</code> with billing turned on to{" "}
              <code className="rounded bg-muted px-1">server/.env</code> to switch it on. Your model above already shows each style on a face like yours.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-[1fr_1fr]">
          <div className="grid content-start gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1.5">
                <Label className="text-xs text-muted-foreground">Hairstyle</Label>
                <Select value={hairId} onValueChange={setHairId}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {hair.map((h) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {beards.length > 0 && (
                <div className="grid gap-1.5">
                  <Label className="text-xs text-muted-foreground">Beard</Label>
                  <Select value={beardId} onValueChange={setBeardId}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {beards.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              {preview && <img src={preview} alt="Your selfie" className="size-16 rounded-xl object-cover" />}
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <ImageUp /> {photo ? "Change selfie" : "Choose a selfie"}
              </Button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
            </div>
            <Button onClick={run} disabled={!photo || busy}>
              {busy ? <Spinner /> : <Sparkles />} {busy ? "Styling your hair…" : "Preview on my photo"}
            </Button>
            {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          </div>
          <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed bg-muted/30">
            {res ? <img src={assetUrl(res.image)} alt="AI hairstyle preview" className="max-h-96 rounded-xl" /> : <p className="p-6 text-center text-sm text-muted-foreground">Your preview appears here.</p>}
          </div>
        </div>
      )}
    </section>
  );
}

export default function Grooming() {
  const { user, setUser } = useAuth();
  const { items } = useWardrobe();
  const saved = user.grooming || {};
  const [profile, setProfile] = useState({
    faceShape: saved.faceShape || "oval",
    hairType: saved.hairType || "straight",
    beardGrowth: saved.beardGrowth || (user.gender === "female" ? "none" : "medium"),
    maintenance: saved.maintenance || "medium",
    undertone: saved.undertone || null,
    skinHex: saved.skinHex || null,
    confidence: saved.confidence || null,
    measurements: saved.measurements || null,
    hairLength: lengthsOf(user).hairLength,
    beardLength: lengthsOf(user).beardLength,
    plan: saved.plan || "any",
  });
  const [hairFilter, setHairFilter] = useState("best");
  const [moreHair, setMoreHair] = useState(false);
  const [pick, setPick] = useState({
    hairStyle: user.avatar?.hairStyle || (user.gender === "female" ? "long-waves" : "textured-crop"),
    hairFade: user.avatar?.hairFade,
    beardStyle: user.avatar?.beardStyle || "none",
    beardFade: user.avatar?.beardFade,
  });
  const [scan, setScan] = useState(null);
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(null);

  const rec = useMemo(() => recommendGrooming({ ...profile, gender: user.gender, stylePreference: user.stylePreference || [] }), [profile, user.gender, user.stylePreference]);
  const dirty = ["faceShape", "hairType", "beardGrowth", "maintenance", "undertone"].some((k) => (saved[k] || null) !== (profile[k] || null)) ||
    (saved.plan || "any") !== profile.plan ||
    profile.hairLength !== lengthsOf(user).hairLength ||
    profile.beardLength !== lengthsOf(user).beardLength;

  const persist = async (p = profile) => {
    setSaving(true);
    try {
      setUser(await api.put("/auth/grooming", p));
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const onScan = async (res) => {
    setScan(res);
    const next = {
      ...profile,
      faceShape: res.shape,
      confidence: res.confidence,
      measurements: res.measurements,
      undertone: res.skin?.undertone || profile.undertone,
      skinHex: res.skin?.skinHex || profile.skinHex,
    };
    setProfile(next);
    if (await persist(next)) toast.success(`${FACE_SHAPES[res.shape].label} face detected (${Math.round(res.confidence * 100)}% confidence)`);
  };

  const apply = async (patch, label) => {
    setApplying(label);
    try {
      setUser(await api.put("/auth/avatar", patch));
      toast.success(`${label} applied to your model`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setApplying(null);
    }
  };

  const palette = profile.undertone ? UNDERTONE_PALETTES[profile.undertone] : null;
  const inBest = palette ? items.filter((i) => palette.best.includes(i.color?.[0])).length : 0;
  const showBeards = user.gender !== "female";
  const viewProfile = { ...user, grooming: { ...user.grooming, faceShape: profile.faceShape, hairType: profile.hairType } };
  const hairList = rec.hair.filter((h) => (hairFilter === "ready" ? h.ready !== false : hairFilter === "grow" ? h.ready === false : true));
  const preview = (patch) => {
    setPick((p) => ({ ...p, ...patch }));
    requestAnimationFrame(() => document.getElementById("length-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Hair & beard"
        title="The cut that suits your face"
        description="StyleSync measures your face shape and skin undertone in the browser, then ranks every haircut and beard style for you."
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="mb-3 flex items-center gap-2 font-medium">
            <ScanFace className="size-4 text-brand-cyan" /> Face scan
          </h2>
          <FaceScan onResult={onScan} />
          {scan && (
            <div className="mt-4 grid gap-2">
              {scan.ranking.slice(0, 3).map((r) => (
                <div key={r.shape} className="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-2 text-xs">
                  <span className={cn(r.shape === scan.shape && "font-medium")}>{FACE_SHAPES[r.shape].label}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-brand-cyan" style={{ width: `${Math.max(3, r.p * 100)}%` }} />
                  </div>
                  <span className="text-right tabular-nums">{Math.round(r.p * 100)}%</span>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                Length {scan.measurements.length} · jaw {scan.measurements.jaw} · forehead {scan.measurements.forehead} · chin {scan.measurements.chinAngle}
              </p>
            </div>
          )}
        </section>

        <section className="grid content-start gap-5 rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-medium">Your grooming profile</h2>
            <Button size="sm" onClick={() => persist().then((ok) => ok && toast.success("Grooming profile saved"))} disabled={!dirty || saving}>
              {saving && <Spinner />} Save
            </Button>
          </div>
          <div className="grid gap-2">
            <Label className="text-xs text-muted-foreground">Face shape {profile.confidence ? `· scanned ${Math.round(profile.confidence * 100)}% sure` : "· or pick it yourself"}</Label>
            <div className="grid grid-cols-4 gap-2">
              {FACE_SHAPE_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={profile.faceShape === id}
                  onClick={() => setProfile({ ...profile, faceShape: id })}
                  className={cn("flex flex-col items-center gap-1 rounded-xl border p-2 text-xs transition", profile.faceShape === id ? "border-primary bg-primary/10" : "hover:border-primary/40")}
                >
                  <span className="block size-14 overflow-hidden rounded-lg">
                    <ModelImage kind="head" size={[112, 112]} azimuth={0} profile={{ ...user, grooming: { faceShape: id }, avatar: { ...user.avatar, hairStyle: user.gender === "female" ? "high-pony" : "buzz", beardStyle: "none" } }} outfit={{}} alt={FACE_SHAPES[id].label} />
                  </span>
                  {FACE_SHAPES[id].label}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{FACE_SHAPES[profile.faceShape].summary}</p>
          </div>
          <GroomingLengths
            gender={user.gender}
            value={{ hairLength: profile.hairLength, beardLength: profile.beardLength, hairType: profile.hairType, beardGrowth: profile.beardGrowth }}
            onChange={(v) => setProfile({ ...profile, ...v })}
          />
          <div className="grid gap-1.5">
            <Label className="text-xs text-muted-foreground">Length plan</Label>
            <ToggleGroup type="single" variant="outline" value={profile.plan} onValueChange={(v) => v && setProfile({ ...profile, plan: v })} className="grid w-full grid-cols-2">
              {LENGTH_PLANS.map((p) => (
                <ToggleGroupItem key={p.id} value={p.id}>
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-xs text-muted-foreground">Daily effort you'll put in</Label>
            <ToggleGroup type="single" variant="outline" value={profile.maintenance} onValueChange={(v) => v && setProfile({ ...profile, maintenance: v })} className="w-full">
              {["low", "medium", "high"].map((t) => (
                <ToggleGroupItem key={t} value={t} className="flex-1 capitalize">
                  {t}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="rounded-xl bg-primary/8 p-3 text-sm">
            <span className="font-medium">Goal for your face: </span>
            {rec.info.goal}
          </div>
        </section>
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto flex items-center gap-2 font-medium">
            <Scissors className="size-4 text-brand-cyan" /> Haircuts for a {rec.info.label.toLowerCase()} face
          </h2>
          <ToggleGroup type="single" variant="outline" size="sm" value={hairFilter} onValueChange={(v) => v && setHairFilter(v)}>
            <ToggleGroupItem value="best">Best overall</ToggleGroupItem>
            <ToggleGroupItem value="ready">Ready now ({rec.hair.filter((h) => h.ready !== false).length})</ToggleGroupItem>
            <ToggleGroupItem value="grow">Grow into ({rec.hair.filter((h) => h.ready === false).length})</ToggleGroupItem>
          </ToggleGroup>
        </div>
        {user.gender !== "female" && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 text-sm">
            <span className="rounded-full bg-brand-cyan/15 px-2.5 py-1 text-xs font-medium text-brand-cyan">Your fade: {rec.fade.label}</span>
            <span className="min-w-0 flex-1 text-muted-foreground">{rec.fade.why}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const cur = HAIR_STYLES.find((h) => h.id === pick.hairStyle);
                const style = cur?.fadeable ? cur : rec.hair.find((h) => h.fadeable);
                preview({ hairStyle: style?.id || pick.hairStyle, hairFade: rec.fade.id, reset: style === cur ? undefined : "hair" });
              }}
            >
              <Eye /> Try it
            </Button>
          </div>
        )}
        {!hairList.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing here at your current length — try “Best overall”.</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hairList.slice(0, moreHair ? 18 : 6).map((h, i) => (
            <StyleCard
              key={h.id}
              s={h}
              rank={i}
              kind="hair"
              profile={viewProfile}
              applied={user.avatar?.hairStyle === h.id}
              busy={applying === h.name}
              onApply={() => apply({ hairStyle: h.id, hairName: h.name }, h.name)}
              onPreview={() => preview({ hairStyle: h.id, hairFade: undefined, reset: "hair" })}
            />
          ))}
        </div>
        {hairList.length > 6 && (
          <div className="mt-3 flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => setMoreHair((v) => !v)}>
              {moreHair ? "Show fewer" : `Show ${Math.min(18, hairList.length) - 6} more`}
            </Button>
          </div>
        )}
      </section>

      {showBeards && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 font-medium">
            <Sparkles className="size-4 text-brand-violet" /> Beard styles
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rec.beards.slice(0, 8).map((b, i) => (
              <StyleCard
                key={b.id}
                s={b}
                rank={i}
                kind="beard"
                profile={viewProfile}
                applied={(user.avatar?.beardStyle || "none") === b.id}
                busy={applying === b.name}
                onApply={() => apply({ beardStyle: b.id, beardName: b.name }, b.name)}
                onPreview={() => preview({ beardStyle: b.id, beardFade: undefined, reset: "beard" })}
              />
            ))}
          </div>
        </section>
      )}

      <LengthPreview
        user={user}
        profile={viewProfile}
        lengths={{ hairLength: profile.hairLength, beardLength: profile.beardLength }}
        pick={pick}
        setPick={setPick}
        hairPool={rec.hair}
        beardPool={rec.beards}
        onApply={apply}
        applying={applying}
      />

      <section className="rounded-2xl border bg-card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 font-medium">
            <Palette className="size-4 text-brand-pink" /> Your colour palette
          </h2>
          {profile.skinHex && (
            <span className="ml-auto inline-flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-4 rounded-full border" style={{ background: profile.skinHex }} /> detected skin tone
              {user.avatar?.skinTone !== profile.skinHex && (
                <Button size="xs" variant="outline" onClick={() => apply({ skinTone: profile.skinHex }, "Skin tone")} disabled={!!applying}>
                  Use on my model
                </Button>
              )}
            </span>
          )}
        </div>
        <div className="mb-4">
          <ToggleGroup type="single" variant="outline" size="sm" value={profile.undertone || ""} onValueChange={(v) => setProfile({ ...profile, undertone: v || null })}>
            {["warm", "neutral", "cool"].map((t) => (
              <ToggleGroupItem key={t} value={t} className="capitalize">
                {t}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {!profile.undertone && <p className="mt-2 text-sm text-muted-foreground">Scan your face to detect your undertone, or pick one. Tip: veins look greenish → warm, bluish → cool, both → neutral.</p>}
        </div>
        {palette && (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium">{palette.label} — wear more</p>
              <div className="flex flex-wrap gap-2">
                {palette.best.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs capitalize">
                    <span className="size-4 rounded-full border border-foreground/10" style={{ background: colorHex(c) }} /> {c}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{palette.tip}</p>
            </div>
            <div className="grid content-start gap-3">
              <div>
                <p className="mb-2 text-sm font-medium">Go easy on</p>
                <div className="flex flex-wrap gap-2">
                  {palette.avoid.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-dashed px-2 py-1 text-xs text-muted-foreground capitalize">
                      <span className="size-4 rounded-full opacity-70" style={{ background: colorHex(c) }} /> {c}
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-sm">{palette.metals}</p>
              <p className="text-sm text-muted-foreground">
                {inBest} of your {items.length} pieces are in your best colours.
              </p>
            </div>
          </div>
        )}
      </section>

      <AiHairPreview profile={user} hair={rec.hair.slice(0, 8)} beards={showBeards ? rec.beards.slice(0, 6) : []} />

      <p className="text-center text-xs text-muted-foreground">
        {HAIR_STYLES.length} haircuts and {BEARD_STYLES.length} beard styles in the catalogue · face measurements stay on your device
      </p>
    </div>
  );
}
