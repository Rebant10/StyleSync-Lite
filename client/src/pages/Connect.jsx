import { useState } from "react";
import { CheckCircle2, Laptop, Server, Wifi } from "lucide-react";
import { Logo, Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiOrigin, setApiOrigin, setSessionToken } from "@/lib/api";

const normalise = (v) => {
  let s = String(v || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = `${/^(\d{1,3}\.){3}\d{1,3}(:\d+)?$|^localhost/i.test(s) ? "http" : "https"}://${s}`;
  return s;
};

/** First screen of the Android app: which StyleSync server to talk to (your PC on Wi-Fi, or a deployed one). */
export default function Connect() {
  const [url, setUrl] = useState(apiOrigin() || "");
  const [state, setState] = useState({ busy: false, error: null, ok: null });

  const test = async (e) => {
    e?.preventDefault();
    const target = normalise(url);
    if (!target) return setState({ busy: false, error: "Enter your server's address", ok: null });
    setState({ busy: true, error: null, ok: null });
    try {
      const r = await fetch(`${target}/api/status`, { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error("bad");
      setState({ busy: false, error: null, ok: `Connected to StyleSync ${j.version}` });
      if (target !== apiOrigin()) setSessionToken(null);
      setApiOrigin(target);
      setTimeout(() => window.location.replace("/login"), 600);
    } catch {
      setState({
        busy: false,
        ok: null,
        error: `Couldn't reach StyleSync at ${target}. Check the address, that the server is running, and that your phone is on the same Wi-Fi as the computer.`,
      });
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background px-5 py-8">
      <Logo />
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-8">
        <div>
          <span className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-primary/12">
            <Server className="size-5 text-primary" />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">Connect to your StyleSync</h1>
          <p className="mt-1 text-sm text-muted-foreground">The app keeps your wardrobe on your own StyleSync server. Enter its address once.</p>
        </div>
        <form onSubmit={test} className="grid gap-3">
          <Label htmlFor="server">Server address</Label>
          <Input
            id="server"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="http://192.168.1.20:43118"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          {state.error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          {state.ok && (
            <p className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
              <CheckCircle2 className="size-4" /> {state.ok}
            </p>
          )}
          <Button type="submit" size="lg" className="h-10" disabled={state.busy}>
            {state.busy && <Spinner />} Connect
          </Button>
        </form>
        <div className="grid gap-3 rounded-2xl border bg-card p-4 text-sm">
          <p className="flex gap-2.5">
            <Laptop className="mt-0.5 size-4 shrink-0 text-brand-cyan" />
            <span>
              <b>On your computer:</b> in the StyleSync folder run <code className="rounded bg-muted px-1">npm run build</code> then{" "}
              <code className="rounded bg-muted px-1">npm start</code>. Find its Wi-Fi IP with <code className="rounded bg-muted px-1">ipconfig</code> (Windows) or{" "}
              <code className="rounded bg-muted px-1">ipconfig getifaddr en0</code> (Mac) and enter <code className="rounded bg-muted px-1">http://THAT-IP:43118</code>.
            </span>
          </p>
          <p className="flex gap-2.5">
            <Wifi className="mt-0.5 size-4 shrink-0 text-brand-pink" />
            <span>
              <b>Deployed online</b> (e.g. Render)? Enter its https address instead — then the app works anywhere, and Google sign-in works too.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
