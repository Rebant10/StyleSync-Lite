import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Info, MailCheck, Server } from "lucide-react";
import { toast } from "sonner";
import { GoogleButton } from "@/components/GoogleButton";
import { ModelImage } from "@/components/model3d/ModelView";
import { Logo, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useAuth } from "@/context/auth";
import { api, apiOrigin, isNativeApp } from "@/lib/api";
import { SAMPLE_LOOKS, SAMPLE_PEOPLE } from "@/lib/samples";

function useCountdown(until) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until || until <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [until]);
  return Math.max(0, Math.ceil(((until || 0) - now) / 1000));
}

function CodeField({ value, onChange, onComplete, disabled }) {
  return (
    <InputOTP maxLength={6} value={value} onChange={onChange} onComplete={onComplete} disabled={disabled} inputMode="numeric" pattern="^[0-9]*$" autoFocus containerClassName="justify-center">
      <InputOTPGroup>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <InputOTPSlot key={i} index={i} className="size-11 text-lg sm:size-12" />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}

function DeliveryNote({ pending, onUse }) {
  if (pending?.delivery !== "console") return null;
  return (
    <div className="flex gap-2.5 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs">
      <Info className="mt-0.5 size-4 shrink-0 text-warning" />
      <div className="grid gap-1">
        <p>
          Email sending isn't set up on this server yet, so the code was printed in the server log (look for <code>[mail]</code>). Add a{" "}
          <code>BREVO_API_KEY</code> (or SMTP settings) to email real codes.
        </p>
        {pending.devCode && (
          <p>
            Local dev code: <b className="tracking-widest">{pending.devCode}</b>{" "}
            <button type="button" className="underline" onClick={() => onUse(pending.devCode)}>
              Fill it in
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

export default function Auth({ mode }) {
  const isSignup = mode === "signup";
  const { login, signup, verifyEmail, resetPassword, google, demo } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next");
  const dest = next && next.startsWith("/") ? next : "/dashboard";
  const [form, setForm] = useState({ name: "", email: "", password: "", gender: "male" });
  const [stage, setStage] = useState("form");
  const [pending, setPending] = useState(null);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const resendIn = useCountdown(pending?.resendAt);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  useEffect(() => {
    setStage("form");
    setError(null);
    setCode("");
  }, [mode]);

  const awaitCode = (info, nextStage) => {
    setPending({ ...info, resendAt: Date.now() + (info.resendIn || 30) * 1000 });
    setCode("");
    setError(null);
    setStage(nextStage);
  };

  const finish = (user) => navigate(user?.onboarded ? dest : "/welcome", { replace: true });

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      if (err.body?.needsVerification) awaitCode(err.body, "verify");
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (isSignup) {
        const r = await signup(form);
        if (r.needsVerification) awaitCode(r, "verify");
        else finish(r.user);
      } else {
        const r = await login(form.email, form.password);
        finish(r.user);
      }
    });
  };

  const confirm = (value = code) =>
    run(async () => {
      if (value.length !== 6) throw new Error("Enter all 6 digits");
      const r = await verifyEmail(pending.email, value);
      toast.success("Email confirmed — welcome to StyleSync");
      finish(r.user);
    }).catch(() => {});

  const resend = (purpose) =>
    run(async () => {
      const r = await api.post("/auth/resend-code", { email: pending.email, purpose });
      setPending({ ...r, resendAt: Date.now() + (r.resendIn || 30) * 1000 });
      setCode("");
      toast.success(`New code sent to ${pending.email}`);
    });

  const sendReset = (e) => {
    e.preventDefault();
    run(async () => awaitCode(await api.post("/auth/forgot", { email: form.email }), "reset"));
  };

  const doReset = (e) => {
    e.preventDefault();
    run(async () => {
      if (code.length !== 6) throw new Error("Enter the 6-digit code from the email");
      const r = await resetPassword(pending.email, code, newPassword);
      toast.success("Password updated — you're signed in");
      finish(r.user);
    });
  };

  const onGoogle = (credential) =>
    run(async () => {
      const r = await google(credential);
      toast.success(r.created ? "Account created with Google" : `Signed in as ${r.user.email}`);
      finish(r.user);
    });

  const tryDemo = (g) =>
    run(async () => {
      await demo(g);
      navigate(dest, { replace: true });
    });

  const person = form.gender === "female" ? SAMPLE_PEOPLE.female : SAMPLE_PEOPLE.male;
  const back = (
    <button type="button" onClick={() => (setStage("form"), setError(null))} className="mb-4 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" /> Back
    </button>
  );

  let body;
  if (stage === "verify") {
    body = (
      <>
        {back}
        <span className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-primary/12">
          <MailCheck className="size-5 text-primary" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          We sent a 6-digit code to <b className="text-foreground">{pending?.email}</b>. Enter it to confirm the address is yours. It expires in {Math.round((pending?.expiresIn || 600) / 60)} minutes.
        </p>
        <div className="mt-6 grid gap-4">
          <CodeField value={code} onChange={setCode} onComplete={confirm} disabled={busy} />
          <DeliveryNote pending={pending} onUse={(c) => (setCode(c), confirm(c))} />
          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button size="lg" className="h-10" onClick={() => confirm()} disabled={busy || code.length !== 6}>
            {busy && <Spinner />} Confirm email
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Didn't get it? Check spam, or{" "}
            <button type="button" className="font-medium text-foreground underline-offset-4 hover:underline disabled:no-underline disabled:opacity-50" disabled={resendIn > 0 || busy} onClick={() => resend("verify")}>
              {resendIn > 0 ? `send a new code in ${resendIn}s` : "send a new code"}
            </button>
          </p>
        </div>
      </>
    );
  } else if (stage === "forgot") {
    body = (
      <>
        {back}
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="mt-1 text-sm text-muted-foreground">Enter your account email and we'll send a 6-digit code.</p>
        <form onSubmit={sendReset} className="mt-6 grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} placeholder="you@college.ac.in" />
          </div>
          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="h-10" disabled={busy}>
            {busy && <Spinner />} Send code
          </Button>
        </form>
      </>
    );
  } else if (stage === "reset") {
    body = (
      <>
        <button type="button" onClick={() => setStage("forgot")} className="mb-4 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Back
        </button>
        <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          If <b className="text-foreground">{pending?.email}</b> has a StyleSync account, a code is on its way.
        </p>
        <form onSubmit={doReset} className="mt-6 grid gap-4">
          <CodeField value={code} onChange={setCode} disabled={busy} />
          <DeliveryNote pending={pending} onUse={setCode} />
          <div className="grid gap-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="h-10" disabled={busy}>
            {busy && <Spinner />} Save password & sign in
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            <button type="button" className="font-medium text-foreground underline-offset-4 hover:underline disabled:no-underline disabled:opacity-50" disabled={resendIn > 0 || busy} onClick={() => resend("reset")}>
              {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
            </button>
          </p>
        </form>
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">{isSignup ? "Build your wardrobe" : "Welcome back"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isSignup ? "Takes a minute. We'll confirm your email, then set up your model. Your wardrobe starts empty — it's only your clothes." : "Sign in to see today's outfit."}
        </p>
        <div className="mt-6">
          <GoogleButton onCredential={onGoogle} disabled={busy} text={isSignup ? "signup_with" : "signin_with"} />
        </div>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or with email <span className="h-px flex-1 bg-border" />
        </div>
        <form onSubmit={submit} className="grid gap-4">
          {isSignup && (
            <div className="grid gap-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" autoComplete="name" value={form.name} onChange={set("name")} placeholder="Your name" />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={form.email} onChange={set("email")} placeholder="you@college.ac.in" />
          </div>
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password">Password</Label>
              {!isSignup && (
                <button type="button" onClick={() => (setStage("forgot"), setError(null))} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              id="password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={isSignup ? 8 : undefined}
              value={form.password}
              onChange={set("password")}
              placeholder={isSignup ? "At least 8 characters" : "Your password"}
            />
          </div>
          {isSignup && (
            <>
              <div className="grid gap-1.5">
                <Label>Style me as</Label>
                <ToggleGroup type="single" variant="outline" value={form.gender} onValueChange={(v) => v && set("gender")(v)} className="w-full">
                  <ToggleGroupItem value="male" className="flex-1">Men's</ToggleGroupItem>
                  <ToggleGroupItem value="female" className="flex-1">Women's</ToggleGroupItem>
                  <ToggleGroupItem value="other" className="flex-1">Both</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </>
          )}
          {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="h-10" disabled={busy}>
            {busy && <Spinner />} {isSignup ? "Create account" : "Sign in"}
          </Button>
        </form>
        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or explore a demo <span className="h-px flex-1 bg-border" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => tryDemo("male")} disabled={busy}>
            Male demo
          </Button>
          <Button variant="outline" onClick={() => tryDemo("female")} disabled={busy}>
            Female demo
          </Button>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isSignup ? "Already have an account? " : "New to StyleSync? "}
          <Link to={isSignup ? "/login" : "/signup"} className="font-medium text-foreground underline-offset-4 hover:underline">
            {isSignup ? "Sign in" : "Create one"}
          </Link>
        </p>
        {isNativeApp() && (
          <Link to="/connect" className="mt-3 inline-flex items-center justify-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <Server className="size-3.5" /> Server: {apiOrigin() || "not set"} · change
          </Link>
        )}
      </>
    );
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <Link to="/" className="w-fit">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{body}</div>
      </div>
      <div className="stage-glow relative hidden items-end justify-center border-l bg-card/40 lg:flex">
        <div className="bg-grid absolute inset-0 opacity-40 [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" />
        <div className="animate-float relative h-[78vh] max-h-[44rem] w-full max-w-sm pb-10">
          <ModelImage size={[380, 700]} profile={{ ...person, gender: form.gender }} outfit={form.gender === "female" ? SAMPLE_LOOKS.brunch : SAMPLE_LOOKS.college} alt="StyleSync model" />
        </div>
      </div>
    </div>
  );
}
