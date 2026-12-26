import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "../db/index.js";
import { sessions, users } from "../db/schema.js";

const sessionCache = new Map(); // token -> { user, expiresAt, cachedAt }
const SESSION_CACHE_TTL_MS = 30_000;

export function invalidateUserCache(userId) {
  for (const [tok, entry] of sessionCache.entries()) {
    if (entry.user.id === userId) sessionCache.delete(tok);
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, originalHex] = storedHash.split(":");
  const hashBuffer = crypto.scryptSync(password, salt, 64);
  const originalBuffer = Buffer.from(originalHex, "hex");
  return (
    hashBuffer.length === originalBuffer.length &&
    crypto.timingSafeEqual(hashBuffer, originalBuffer)
  );
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    token,
    userId,
    expiresAt,
  });

  return token;
}

export async function getUserByToken(token) {
  if (!token) return null;

  const cached = sessionCache.get(token);
  if (
    cached &&
    Date.now() - cached.cachedAt < SESSION_CACHE_TTL_MS &&
    cached.expiresAt > new Date()
  ) {
    return cached.user;
  }

  const rows = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
    .limit(1);

  if (!rows[0]) return null;
  sessionCache.set(token, {
    user: rows[0].user,
    expiresAt: rows[0].expiresAt,
    cachedAt: Date.now(),
  });
  return rows[0].user;
}

export async function requireAuth(c, next) {
  const header = c.req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  const user = await getUserByToken(token);
  if (!user) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", user);
  c.set("token", token);
  await next();
}
