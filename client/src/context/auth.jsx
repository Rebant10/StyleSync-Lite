import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, isNativeApp, setSessionToken } from "@/lib/api";
import { cityFromIp } from "@/lib/location";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(null);
  const [options, setOptions] = useState({ google: null, emailVerification: true, emailDelivery: "console" });

  useEffect(() => {
    let alive = true;
    api
      .get("/auth/me")
      .then((u) => alive && setUser(u))
      .catch(() => alive && setUser(null))
      .finally(() => alive && setLoading(false));
    api
      .get("/status")
      .then((s) => alive && setStatus(s.features))
      .catch(() => {});
    api
      .get("/auth/options")
      .then((o) => alive && setOptions(o))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // In the Android app, Google sign-in finishes in the phone's browser and comes back as stylesync://auth?code=…
  useEffect(() => {
    if (!isNativeApp()) return;
    let handle;
    import("@capacitor/app").then(({ App }) => {
      handle = App.addListener("appUrlOpen", async ({ url }) => {
        const code = new URL(url.replace(/^stylesync:\/\//, "https://app/")).searchParams.get("code");
        if (!code) return;
        try {
          const r = await api.post("/auth/app-exchange", { code });
          setUser(r.user);
          import("@capacitor/browser").then(({ Browser }) => Browser.close().catch(() => {}));
          toast.success(`Signed in as ${r.user.email}`);
        } catch (e) {
          toast.error(e.message);
        }
      });
    });
    return () => {
      handle?.then?.((h) => h.remove());
    };
  }, []);

  const needsCity = Boolean(user && user.onboarded && !user.homeCity);
  useEffect(() => {
    if (!needsCity || sessionStorage.getItem("ss-city-tried")) return;
    sessionStorage.setItem("ss-city-tried", "1");
    cityFromIp()
      .then((homeCity) => api.patch("/auth/profile", { homeCity }))
      .then((u) => {
        setUser(u);
        toast.success(`Using live weather for ${u.homeCity}`, { description: "Not right? Change your city in My Model & profile." });
      })
      .catch(() => {});
  }, [needsCity]);

  const accept = useCallback((r) => {
    if (r?.user) setUser(r.user);
    return r;
  }, []);
  const login = useCallback(async (email, password) => accept(await api.post("/auth/login", { email, password })), [accept]);
  const signup = useCallback(async (payload) => accept(await api.post("/auth/signup", payload)), [accept]);
  const verifyEmail = useCallback(async (email, code) => accept(await api.post("/auth/verify-email", { email, code })), [accept]);
  const resetPassword = useCallback(async (email, code, password) => accept(await api.post("/auth/reset", { email, code, password })), [accept]);
  const google = useCallback(async (credential) => accept(await api.post("/auth/google", { credential })), [accept]);
  const demo = useCallback(async (gender) => accept(await api.post("/auth/demo", { gender })), [accept]);
  const logout = useCallback(async () => {
    await api.post("/auth/logout").catch(() => {});
    setSessionToken(null);
    setUser(null);
  }, []);
  const refresh = useCallback(async () => setUser(await api.get("/auth/me")), []);

  const value = useMemo(
    () => ({ user, setUser, loading, status, options, login, signup, verifyEmail, resetPassword, google, demo, logout, refresh }),
    [user, loading, status, options, login, signup, verifyEmail, resetPassword, google, demo, logout, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
