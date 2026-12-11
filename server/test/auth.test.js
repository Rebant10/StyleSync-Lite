import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stylesync-auth-"));
Object.assign(process.env, { DATA_DIR: dir, UPLOADS_DIR: path.join(dir, "uploads"), MONGODB_URI: "", NODE_ENV: "development", SMTP_HOST: "", GOOGLE_CLIENT_ID: "", JWT_SECRET: "test-secret" });

let server;
let base;
const quiet = console.log;

before(async () => {
  console.log = () => {};
  const { initDb } = await import("../src/db/index.js");
  const { createApp } = await import("../src/app.js");
  await initDb();
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api/auth`;
});

after(() => {
  console.log = quiet;
  server?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const post = async (p, body, token) => {
  const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json(), token: r.headers.get("x-session-token") };
};

test("sign-up needs the emailed code before the account can be used", async () => {
  const email = "riya@example.com";
  const s = await post("/signup", { name: "Riya", email, password: "longpassword", gender: "female" });
  assert.equal(s.status, 202);
  assert.equal(s.body.needsVerification, true);
  assert.equal(s.token, null);
  assert.match(s.body.devCode, /^\d{6}$/);

  const early = await post("/login", { email, password: "longpassword" });
  assert.equal(early.status, 403);
  assert.equal(early.body.needsVerification, true);

  const wrong = await post("/verify-email", { email, code: s.body.devCode === "000000" ? "111111" : "000000" });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.error, /tries left/);

  const ok = await post("/verify-email", { email, code: s.body.devCode });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.emailVerified, true);
  assert.ok(ok.token, "session token header for the app");

  const me = await fetch(`${base}/me`, { headers: { Authorization: `Bearer ${ok.token}` } }).then((r) => r.json());
  assert.equal(me.email, email);

  const login = await post("/login", { email, password: "longpassword" });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.email, email);

  const again = await post("/signup", { email, password: "anotherpass" });
  assert.equal(again.status, 409);
});

test("a code stops working after five wrong tries and resends are rate-limited", async () => {
  const email = "spam@example.com";
  const s = await post("/signup", { email, password: "longpassword" });
  const bad = s.body.devCode === "999999" ? "888888" : "999999";
  for (let i = 0; i < 5; i++) await post("/verify-email", { email, code: bad });
  const locked = await post("/verify-email", { email, code: s.body.devCode });
  assert.equal(locked.status, 429);
  const resend = await post("/resend-code", { email });
  assert.equal(resend.status, 429);
  assert.ok(resend.body.retryAfter > 0);
});

test("forgot password resets with a code and doesn't reveal unknown emails", async () => {
  const unknown = await post("/forgot", { email: "nobody@example.com" });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.devCode, undefined);

  const email = "riya@example.com";
  const f = await post("/forgot", { email });
  assert.equal(f.status, 200);
  const r = await post("/reset", { email, code: f.body.devCode, password: "brandnewpass" });
  assert.equal(r.status, 200);
  assert.equal((await post("/login", { email, password: "longpassword" })).status, 401);
  assert.equal((await post("/login", { email, password: "brandnewpass" })).status, 200);
});

test("Google sign-in explains when it isn't configured", async () => {
  const opts = await fetch(`${base}/options`).then((r) => r.json());
  assert.equal(opts.google, null);
  const g = await post("/google", { credential: "x" });
  assert.equal(g.status, 501);
});

test("app hand-off codes are single use", async () => {
  const demo = await post("/demo", { gender: "male" });
  const { body } = await post("/app-handoff", {}, demo.token);
  const first = await post("/app-exchange", { code: body.code });
  assert.equal(first.status, 200);
  assert.ok(first.token);
  const second = await post("/app-exchange", { code: body.code });
  assert.equal(second.status, 401);
});

test("the app's Google sign-in page has a script that runs", async () => {
  const html = await (await fetch(base.replace("/api/auth", "/app/google"))).text();
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0]));
});
