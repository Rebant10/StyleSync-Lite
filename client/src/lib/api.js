const SERVER_KEY = "stylesync.server";
const TOKEN_KEY = "stylesync.token";

/** True inside the Android/iOS app shell (Capacitor). */
export const isNativeApp = () => typeof window !== "undefined" && Boolean(window.Capacitor?.isNativePlatform?.());

/** Where the API lives. Empty = same origin (web). The Android app stores the address the user typed. */
export function apiOrigin() {
  let stored = "";
  try {
    stored = localStorage.getItem(SERVER_KEY) || "";
  } catch {
    stored = "";
  }
  return (stored || import.meta.env.VITE_API_ORIGIN || "").replace(/\/+$/, "");
}

export function setApiOrigin(url) {
  const clean = String(url || "").trim().replace(/\/+$/, "");
  if (clean) localStorage.setItem(SERVER_KEY, clean);
  else localStorage.removeItem(SERVER_KEY);
}

// The web app on the same origin uses an httpOnly cookie. The app (or a UI hosted apart from the API)
// can't, so it keeps the session token and sends it as a Bearer header.
const crossOrigin = () => Boolean(apiOrigin()) || isNativeApp();
const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
export function setSessionToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Absolute URL for server-hosted files like /uploads/… (needed when the UI isn't served by the API). */
export function assetUrl(url) {
  if (!url || /^(https?:|data:|blob:)/.test(url)) return url;
  return `${apiOrigin()}${url.startsWith("/") ? "" : "/"}${url}`;
}

export class ApiError extends Error {
  constructor(status, message, body) {
    super(message);
    this.status = status;
    this.body = body;
    this.code = body?.code;
  }
}

async function request(method, path, body, { signal } = {}) {
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const cross = crossOrigin();
  const token = cross ? readToken() : null;
  const headers = { ...(body && !isForm && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) };
  let res;
  try {
    res = await fetch(`${apiOrigin()}/api${path}`, {
      method,
      credentials: cross ? "omit" : "include",
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
      signal,
    });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new ApiError(
      0,
      cross && isNativeApp() ? `Can't reach your StyleSync server at ${apiOrigin() || "(not set)"} — check the address and that it's running.` : "Can't reach StyleSync right now — check your connection and try again.",
    );
  }
  const issued = res.headers.get("X-Session-Token");
  if (issued && cross) setSessionToken(issued);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data);
  return data;
}

export const api = {
  get: (p, o) => request("GET", p, null, o),
  post: (p, b, o) => request("POST", p, b, o),
  put: (p, b, o) => request("PUT", p, b, o),
  patch: (p, b, o) => request("PATCH", p, b, o),
  del: (p, o) => request("DELETE", p, null, o),
};

export const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
  return s ? `?${s}` : "";
};
