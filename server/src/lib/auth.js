import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { db } from "../db/index.js";
import { HttpError } from "./http.js";

const COOKIE = "ss_token";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

export function issueSession(res, userId) {
  const token = jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: "30d" });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Follow the actual connection (proxy-aware via "trust proxy") so plain-HTTP LAN use of `npm start` can still sign in.
    secure: res.req?.secure === true,
    maxAge: MAX_AGE,
  });
  return token;
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

function readToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  return req.cookies?.[COOKIE];
}

export async function currentUser(req) {
  const token = readToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return await db.users.findOne({ _id: payload.sub });
  } catch {
    return null;
  }
}

export async function requireAuth(req, _res, next) {
  const user = await currentUser(req);
  if (!user) return next(new HttpError(401, "Please sign in to continue"));
  req.user = user;
  req.userId = user._id;
  next();
}

export function publicUser(u) {
  if (!u) return null;
  return {
    id: u._id,
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified !== false,
    hasPassword: Boolean(u.passwordHash),
    google: Boolean(u.googleId),
    picture: u.picture || null,
    gender: u.gender || "male",
    bodyType: u.bodyType || "regular",
    homeCity: u.homeCity || "",
    stylePreference: u.stylePreference || [],
    avatar: u.avatar || null,
    grooming: u.grooming || null,
    modelPhoto: u.modelPhoto || null,
    onboarded: Boolean(u.onboarded),
    createdAt: u.createdAt,
  };
}
