import crypto from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { clearSession, issueSession, publicUser, requireAuth } from "../lib/auth.js";
import { badRequest, HttpError } from "../lib/http.js";
import { emailDelivery, sendCode } from "../lib/mail.js";
import { addStarterWardrobe } from "../services/wardrobe.js";
import { emptyTaste } from "../engine/taste.js";
import { BEARD_FADES, DEFAULT_LENGTHS, FACE_SHAPE_IDS, HAIR_FADES, LENGTH_PLANS } from "../../../shared/grooming.js";

const router = Router();

const GENDERS = ["male", "female", "other"];
const BODY_TYPES = ["slim", "regular", "athletic", "broad", "curvy", "plus"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function defaultAvatar(gender) {
  return gender === "female"
    ? { skinTone: "#c68a5f", build: "regular", hairStyle: "long-waves", hairColor: "#2a1a12", beardStyle: "none" }
    : { skinTone: "#b97a56", build: "regular", hairStyle: "textured-crop", hairColor: "#1e1410", beardStyle: "stubble" };
}

async function createUser({ name, email, password, gender, starter, emailVerified = true, googleId, picture }) {
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;
  const g = GENDERS.includes(gender) ? gender : "male";
  const user = await db.users.insertOne({
    name,
    email,
    passwordHash,
    emailVerified,
    ...(googleId && { googleId }),
    ...(picture && { picture }),
    gender: g,
    bodyType: "regular",
    homeCity: "",
    stylePreference: [],
    avatar: defaultAvatar(g),
    grooming: null,
    taste: emptyTaste(),
    onboarded: false,
    starterPending: Boolean(starter),
  });
  return user;
}

/** Adds the sample closet the first time an account becomes usable (after its email is confirmed). */
async function activate(user) {
  if (!user.starterPending) return user;
  await addStarterWardrobe(user._id, user.gender === "female" ? "female" : "male");
  return db.users.updateOne({ _id: user._id }, { $set: { starterPending: false } });
}

// ─── One-time codes ──────────────────────────────────────────────────────────

const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;
const hashCode = (code, userId) => crypto.createHash("sha256").update(`${userId}:${code}:${config.jwtSecret}`).digest("hex");

/** Creates a fresh 6-digit code for `purpose`, stores only its hash, and emails it. */
async function issueCode(user, purpose) {
  const prev = user.otp;
  if (prev?.purpose === purpose && Date.now() - new Date(prev.sentAt).getTime() < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - new Date(prev.sentAt).getTime())) / 1000);
    throw new HttpError(429, `Please wait ${wait}s before asking for another code`, { retryAfter: wait });
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await db.users.updateOne(
    { _id: user._id },
    { $set: { otp: { purpose, hash: hashCode(code, user._id), expiresAt: new Date(Date.now() + config.otpTtlMs).toISOString(), attempts: 0, sentAt: new Date().toISOString() } } },
  );
  let delivery;
  try {
    delivery = await sendCode(user.email, code, purpose);
  } catch (e) {
    console.error("[mail] send failed:", e.message);
    await db.users.updateOne({ _id: user._id }, { $unset: { otp: "" } });
    throw new HttpError(502, "We couldn't send the email right now. Check the address and try again in a minute.");
  }
  return {
    email: user.email,
    delivery,
    expiresIn: Math.round(config.otpTtlMs / 1000),
    resendIn: Math.round(RESEND_COOLDOWN_MS / 1000),
    // Local development without SMTP: show the code in the UI so testing doesn't need the terminal.
    ...(delivery === "console" && config.dev && { devCode: code }),
  };
}

/** Checks a code; throws a friendly error and counts the attempt when it's wrong. */
async function checkCode(user, purpose, code) {
  const otp = user?.otp;
  if (!otp || otp.purpose !== purpose) throw badRequest("Ask for a new code — there's no active one for this email");
  if (new Date(otp.expiresAt).getTime() < Date.now()) throw badRequest("That code has expired. Tap “Send a new code”.", { expired: true });
  if (otp.attempts >= MAX_ATTEMPTS) throw new HttpError(429, "Too many wrong tries. Ask for a new code.", { expired: true });
  const ok = crypto.timingSafeEqual(Buffer.from(hashCode(String(code || "").trim(), user._id)), Buffer.from(otp.hash));
  if (!ok) {
    await db.users.updateOne({ _id: user._id }, { $inc: { "otp.attempts": 1 } });
    const left = MAX_ATTEMPTS - otp.attempts - 1;
    throw badRequest(left > 0 ? `That code isn't right — ${left} ${left === 1 ? "try" : "tries"} left` : "Too many wrong tries. Ask for a new code.", { expired: left <= 0 });
  }
}

/** Session for the browser (cookie) and for the mobile app (token in a header). */
function signIn(res, user) {
  const token = issueSession(res, user._id);
  res.setHeader("X-Session-Token", token);
  return publicUser(user);
}

const verifyFirst = (extra) => new HttpError(403, "Confirm your email first — we've sent you a 6-digit code", { needsVerification: true, ...extra });

// ─── Email + password ────────────────────────────────────────────────────────

router.get("/options", (_req, res) => {
  res.json({ google: config.googleClientId || null, emailVerification: config.emailVerification, emailDelivery: emailDelivery() });
});

router.post("/signup", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const name = String(req.body.name || "").trim().slice(0, 60) || email.split("@")[0];
  if (!EMAIL_RE.test(email)) throw badRequest("Enter a valid email address");
  if (password.length < 8) throw badRequest("Password must be at least 8 characters");
  const existing = await db.users.findOne({ email });
  if (existing && existing.emailVerified !== false) throw new HttpError(409, "An account with this email already exists — sign in, or use “Forgot password”");
  let user;
  if (existing) {
    // An unconfirmed sign-up doesn't own the address — whoever proves it with the code does.
    user = await db.users.updateOne(
      { _id: existing._id },
      { $set: { name, passwordHash: await bcrypt.hash(password, 10), gender: GENDERS.includes(req.body.gender) ? req.body.gender : existing.gender } },
    );
  } else {
    user = await createUser({ name, email, password, gender: req.body.gender, starter: req.body.starter === true, emailVerified: !config.emailVerification });
  }
  if (!config.emailVerification) {
    user = await activate(user);
    return res.status(201).json({ user: signIn(res, user) });
  }
  res.status(202).json({ needsVerification: true, ...(await issueCode(user, "verify")) });
});

router.post("/verify-email", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await db.users.findOne({ email });
  if (!user) throw badRequest("No sign-up found for this email");
  if (user.emailVerified !== false) throw badRequest("This email is already confirmed — sign in");
  await checkCode(user, "verify", req.body.code);
  let done = await db.users.updateOne({ _id: user._id }, { $set: { emailVerified: true, emailVerifiedAt: new Date().toISOString() }, $unset: { otp: "" } });
  done = await activate(done);
  res.json({ user: signIn(res, done) });
});

router.post("/resend-code", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const purpose = req.body.purpose === "reset" ? "reset" : "verify";
  const user = await db.users.findOne({ email });
  if (purpose === "verify") {
    if (!user || user.emailVerified !== false) throw badRequest("There's nothing to confirm for this email — sign in instead");
    return res.json(await issueCode(user, "verify"));
  }
  if (!user) return res.json({ email, delivery: emailDelivery(), expiresIn: Math.round(config.otpTtlMs / 1000), resendIn: 30 });
  res.json(await issueCode(user, "reset"));
});

router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await db.users.findOne({ email });
  if (user && !user.passwordHash && user.googleId) {
    throw new HttpError(401, "This account uses Google sign-in. Tap “Continue with Google”, or use “Forgot password” to add a password.");
  }
  if (!user || !user.passwordHash || !(await bcrypt.compare(String(req.body.password || ""), user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect");
  }
  if (user.emailVerified === false) {
    let sent = null;
    try {
      sent = await issueCode(user, "verify");
    } catch (e) {
      if (e.status !== 429) throw e;
    }
    throw verifyFirst({ email, ...(sent || { delivery: emailDelivery(), resendIn: 30 }) });
  }
  res.json({ user: signIn(res, user) });
});

/** Always answers the same way, so nobody can probe which emails have accounts. */
router.post("/forgot", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest("Enter a valid email address");
  const user = await db.users.findOne({ email });
  let info = { email, delivery: emailDelivery(), expiresIn: Math.round(config.otpTtlMs / 1000), resendIn: 30 };
  if (user) info = await issueCode(user, "reset");
  res.json(info);
});

router.post("/reset", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (password.length < 8) throw badRequest("Password must be at least 8 characters");
  const user = await db.users.findOne({ email });
  if (!user) throw badRequest("That code isn't right");
  await checkCode(user, "reset", req.body.code);
  let done = await db.users.updateOne(
    { _id: user._id },
    { $set: { passwordHash: await bcrypt.hash(password, 10), emailVerified: true }, $unset: { otp: "" } },
  );
  done = await activate(done);
  res.json({ user: signIn(res, done) });
});

// ─── Google ──────────────────────────────────────────────────────────────────

async function verifyGoogle(credential) {
  if (!config.googleClientId) throw new HttpError(501, "Google sign-in isn't set up on this server yet (GOOGLE_CLIENT_ID is missing)");
  if (!credential || typeof credential !== "string") throw badRequest("Missing Google credential");
  let info;
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(8000) });
    info = await r.json();
    if (!r.ok) throw new Error(info.error_description || "invalid token");
  } catch {
    throw new HttpError(401, "Google couldn't confirm this sign-in. Try again.");
  }
  if (info.aud !== config.googleClientId) throw new HttpError(401, "This Google sign-in was meant for a different app");
  if (!["accounts.google.com", "https://accounts.google.com"].includes(info.iss)) throw new HttpError(401, "Unexpected Google token issuer");
  if (Number(info.exp) * 1000 < Date.now()) throw new HttpError(401, "Google sign-in expired — try again");
  if (String(info.email_verified) !== "true") throw new HttpError(401, "Your Google email isn't verified");
  return { sub: info.sub, email: String(info.email).toLowerCase(), name: info.name || info.given_name || "", picture: info.picture || "" };
}

async function googleUser(g) {
  let user = (await db.users.findOne({ googleId: g.sub })) || (await db.users.findOne({ email: g.email }));
  if (user) {
    // Google has proved the address, so an unconfirmed password sign-up for it can't keep a stranger's password.
    const takeover = user.emailVerified === false;
    user = await db.users.updateOne(
      { _id: user._id },
      { $set: { googleId: g.sub, emailVerified: true, ...(takeover && { passwordHash: null }), ...(g.picture && { picture: g.picture }) }, $unset: { otp: "" } },
    );
    return { user: await activate(user), created: false };
  }
  user = await createUser({ name: g.name || g.email.split("@")[0], email: g.email, password: null, starter: false, emailVerified: true, googleId: g.sub, picture: g.picture });
  return { user: await activate(user), created: true };
}

router.post("/google", async (req, res) => {
  const { user, created } = await googleUser(await verifyGoogle(req.body.credential));
  res.status(created ? 201 : 200).json({ user: signIn(res, user), created });
});

// The Android app signs in with Google in the phone's browser (Google blocks embedded web views), then
// returns to the app with a short-lived one-time code that it swaps for a session.
const handoffs = new Map();
router.post("/app-handoff", requireAuth, (req, res) => {
  const code = crypto.randomBytes(24).toString("base64url");
  handoffs.set(code, { userId: req.userId, exp: Date.now() + 2 * 60 * 1000 });
  for (const [k, v] of handoffs) if (v.exp < Date.now()) handoffs.delete(k);
  res.json({ code });
});
router.post("/app-exchange", async (req, res) => {
  const h = handoffs.get(String(req.body.code || ""));
  handoffs.delete(String(req.body.code || ""));
  if (!h || h.exp < Date.now()) throw new HttpError(401, "That sign-in link has expired — try again from the app");
  const user = await db.users.findOne({ _id: h.userId });
  if (!user) throw new HttpError(401, "Account not found");
  res.json({ user: signIn(res, user) });
});

router.post("/demo", async (req, res) => {
  const gender = req.body.gender === "female" ? "female" : "male";
  const email = `demo-${gender}@stylesync.app`;
  const name = gender === "female" ? "Female demo" : "Male demo";
  let user = await db.users.findOne({ email });
  if (!user) {
    user = await activate(await createUser({ name, email, password: crypto.randomBytes(18).toString("hex"), gender, starter: true }));
    user = await db.users.updateOne(
      { _id: user._id },
      { $set: { onboarded: true, grooming: { faceShape: "oval", hairType: "straight", beardGrowth: gender === "female" ? "none" : "medium", maintenance: "medium", ...DEFAULT_LENGTHS[gender] } } },
    );
  } else if (/\(demo\)$/.test(user.name)) {
    user = await db.users.updateOne({ _id: user._id }, { $set: { name, homeCity: "" } });
  }
  if (user.grooming?.hairLength === undefined) {
    user = await db.users.updateOne({ _id: user._id }, { $set: { grooming: { faceShape: "oval", hairType: "straight", beardGrowth: "medium", maintenance: "medium", ...(user.grooming || {}), ...DEFAULT_LENGTHS[gender] } } });
  }
  res.json({ user: signIn(res, user) });
});

router.post("/logout", (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => res.json(publicUser(req.user)));

router.patch("/profile", requireAuth, async (req, res) => {
  const set = {};
  const b = req.body || {};
  if (b.name !== undefined) set.name = String(b.name).trim().slice(0, 60) || req.user.name;
  if (b.gender !== undefined && GENDERS.includes(b.gender)) set.gender = b.gender;
  if (b.bodyType !== undefined && BODY_TYPES.includes(b.bodyType)) set.bodyType = b.bodyType;
  if (b.homeCity !== undefined) set.homeCity = String(b.homeCity).trim().slice(0, 60);
  if (Array.isArray(b.stylePreference)) set.stylePreference = b.stylePreference.map(String).slice(0, 8);
  if (b.onboarded !== undefined) set.onboarded = Boolean(b.onboarded);
  const user = await db.users.updateOne({ _id: req.userId }, { $set: set });
  res.json(publicUser(user));
});

const HEX = /^#[0-9a-f]{6}$/i;
const inRange = (v, lo, hi) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi;
router.put("/avatar", requireAuth, async (req, res) => {
  const a = req.body || {};
  const avatar = {
    ...(req.user.avatar || {}),
    ...(HEX.test(a.skinTone) && { skinTone: a.skinTone }),
    ...(HEX.test(a.hairColor) && { hairColor: a.hairColor }),
    ...(typeof a.hairStyle === "string" && { hairStyle: a.hairStyle.slice(0, 40), hairName: String(a.hairName || "").slice(0, 60) }),
    ...(typeof a.beardStyle === "string" && { beardStyle: a.beardStyle.slice(0, 40), beardName: String(a.beardName || "").slice(0, 60) }),
    ...(HEX.test(a.eyeColor) && { eyeColor: a.eyeColor }),
    ...(["slim", "regular", "athletic", "broad", "curvy", "plus"].includes(a.build) && { build: a.build }),
    ...(["short", "average", "tall"].includes(a.height) && { height: a.height }),
    ...(HAIR_FADES.some((f) => f.id === a.hairFade) && { hairFade: a.hairFade }),
    ...(BEARD_FADES.some((f) => f.id === a.beardFade) && { beardFade: a.beardFade }),
    ...(inRange(a.heightCm, 120, 220) && { heightCm: Math.round(Number(a.heightCm)) }),
    ...(inRange(a.weightKg, 30, 200) && { weightKg: Math.round(Number(a.weightKg)) }),
  };
  // Picking a new style without a fade goes back to that style's usual fade.
  const prev = req.user.avatar || {};
  if (typeof a.hairStyle === "string" && a.hairStyle !== prev.hairStyle && a.hairFade === undefined) delete avatar.hairFade;
  if (typeof a.beardStyle === "string" && a.beardStyle !== prev.beardStyle && a.beardFade === undefined) delete avatar.beardFade;
  const user = await db.users.updateOne({ _id: req.userId }, { $set: { avatar } });
  res.json(publicUser(user));
});

/** Partial update — only the fields sent are changed, so Profile can save lengths without touching the face scan. */
router.put("/grooming", requireAuth, async (req, res) => {
  const g = req.body || {};
  const prev = req.user.grooming || {};
  const pick = (k, ok, clean = (v) => v) => (g[k] !== undefined && ok(g[k]) ? { [k]: clean(g[k]) } : {});
  const num = (lo, hi) => (v) => v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi;
  const grooming = {
    hairType: "straight",
    beardGrowth: "medium",
    maintenance: "medium",
    ...prev,
    ...pick("faceShape", (v) => FACE_SHAPE_IDS.includes(v)),
    ...pick("confidence", (v) => v === null || Number.isFinite(Number(v)), (v) => (v === null ? null : Number(v))),
    ...pick("measurements", (v) => v === null || typeof v === "object"),
    ...pick("undertone", (v) => v === null || ["warm", "cool", "neutral"].includes(v)),
    ...pick("skinHex", (v) => v === null || HEX.test(v)),
    ...pick("hairType", (v) => ["straight", "wavy", "curly", "coily"].includes(v)),
    ...pick("beardGrowth", (v) => ["none", "patchy", "medium", "full"].includes(v)),
    ...pick("maintenance", (v) => ["low", "medium", "high"].includes(v)),
    ...pick("hairLength", num(0, 120), (v) => Math.round(Number(v) * 10) / 10),
    ...pick("beardLength", num(0, 300), (v) => Math.round(Number(v))),
    ...pick("plan", (v) => LENGTH_PLANS.some((p) => p.id === v)),
    updatedAt: new Date().toISOString(),
  };
  if (g.measurements) grooming.measuredAt = grooming.updatedAt;
  const user = await db.users.updateOne({ _id: req.userId }, { $set: { grooming } });
  res.json(publicUser(user));
});

router.post("/starter", requireAuth, async (req, res) => {
  const count = await db.clothes.countDocuments({ userId: req.userId, source: "starter" });
  if (count > 0) throw badRequest("Your starter wardrobe is already added");
  const items = await addStarterWardrobe(req.userId, req.user.gender === "female" ? "female" : "male");
  res.status(201).json({ added: items.length });
});

router.delete("/starter", requireAuth, async (req, res) => {
  const removed = await db.clothes.deleteMany({ userId: req.userId, source: "starter" });
  res.json({ removed });
});

export default router;
