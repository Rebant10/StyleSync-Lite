import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/context/auth";
import { useTheme } from "@/context/theme";
import { apiOrigin, isNativeApp } from "@/lib/api";

function GoogleG(props) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" {...props}>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

let gisLoading = null;
const loadGis = () =>
  (gisLoading ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gisLoading = null;
      reject(new Error("Couldn't load Google sign-in — check your connection"));
    };
    document.head.appendChild(s);
  }));

function SetupHelp({ open, onOpenChange }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:43217";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Turn on “Continue with Google”</DialogTitle>
          <DialogDescription>Google sign-in needs a free OAuth client ID from Google. It takes about five minutes, once.</DialogDescription>
        </DialogHeader>
        <ol className="grid list-decimal gap-2 pl-5 text-sm">
          <li>
            Open{" "}
            <a className="underline" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">
              Google Cloud Console → Credentials
            </a>{" "}
            (create a project if asked) and set up the OAuth consent screen as “External”.
          </li>
          <li>
            Create credentials → <b>OAuth client ID</b> → type <b>Web application</b>.
          </li>
          <li>
            Under <b>Authorized JavaScript origins</b> add <code className="rounded bg-muted px-1">{origin}</code>, plus your deployed address (for example{" "}
            <code className="rounded bg-muted px-1">https://stylesync.onrender.com</code>).
          </li>
          <li>
            Put the client ID in <code className="rounded bg-muted px-1">server/.env</code> as <code className="rounded bg-muted px-1">GOOGLE_CLIENT_ID=…apps.googleusercontent.com</code> and restart StyleSync.
          </li>
        </ol>
        <p className="text-xs text-muted-foreground">Until then, sign up with email — we confirm it with a 6-digit code.</p>
      </DialogContent>
    </Dialog>
  );
}

/** “Continue with Google”: Google's own button on the web, the phone's browser in the app, setup steps if not configured. */
export function GoogleButton({ onCredential, disabled, text = "continue_with" }) {
  const { options } = useAuth();
  const { theme } = useTheme();
  const ref = useRef(null);
  const [help, setHelp] = useState(false);
  const [ready, setReady] = useState(false);
  const cb = useRef(onCredential);
  useEffect(() => {
    cb.current = onCredential;
  }, [onCredential]);
  const native = isNativeApp();
  const clientId = options?.google;

  useEffect(() => {
    if (native || !clientId || !ref.current) return;
    let alive = true;
    loadGis()
      .then(() => {
        if (!alive || !ref.current) return;
        window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => cb.current?.(r.credential), ux_mode: "popup", auto_select: false });
        ref.current.innerHTML = "";
        window.google.accounts.id.renderButton(ref.current, {
          type: "standard",
          theme: theme === "dark" ? "filled_black" : "outline",
          size: "large",
          shape: "pill",
          text,
          width: Math.min(400, ref.current.offsetWidth || 320),
          logo_alignment: "center",
        });
        setReady(true);
      })
      .catch((e) => alive && toast.error(e.message));
    return () => {
      alive = false;
    };
  }, [native, clientId, theme, text]);

  const label = text === "signup_with" ? "Sign up with Google" : text === "signin_with" ? "Sign in with Google" : "Continue with Google";

  if (native) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-10 w-full"
          disabled={disabled}
          onClick={async () => {
            if (!clientId) return setHelp(true);
            const { Browser } = await import("@capacitor/browser");
            await Browser.open({ url: `${apiOrigin()}/app/google` });
          }}
        >
          <GoogleG className="size-4" /> {label}
        </Button>
        <SetupHelp open={help} onOpenChange={setHelp} />
      </>
    );
  }

  if (!clientId) {
    return (
      <>
        <Button type="button" variant="outline" size="lg" className="h-10 w-full" disabled={disabled} onClick={() => setHelp(true)}>
          <GoogleG className="size-4" /> {label}
        </Button>
        <SetupHelp open={help} onOpenChange={setHelp} />
      </>
    );
  }

  return (
    <div className={disabled ? "pointer-events-none opacity-60" : undefined}>
      <div ref={ref} className="flex h-10 w-full justify-center [color-scheme:normal]" />
      {!ready && (
        <Button type="button" variant="outline" size="lg" className="-mt-10 h-10 w-full" disabled>
          <GoogleG className="size-4" /> {label}
        </Button>
      )}
    </div>
  );
}
