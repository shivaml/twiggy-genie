import crypto from "node:crypto";
import { Hono } from "hono";
import { and, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/index.js";
import { emailOtps, users } from "../db/schema.js";
import {
  createSession,
  hashPassword,
  invalidateUserCache,
  requireAuth,
  verifyPassword,
} from "../lib/auth.js";
import { CITY_CENTERS } from "../lib/geo.js";
import { normalizeDiet } from "../lib/guardrails.js";

const authRoutes = new Hono();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  name: z.string().min(1),
  city: z.string().default("Bengaluru"),
  address: z.string().default("City Center"),
  diet: z.string().default("veg"),
  allergens: z.array(z.string()).default([]),
  budget: z.number().int().positive().default(500),
});

authRoutes.post("/api/auth/signup", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    return c.json({ error: "Email already registered" }, 409);
  }

  const coords = CITY_CENTERS[data.city] || CITY_CENTERS.Bengaluru;
  const [user] = await db
    .insert(users)
    .values({
      email,
      passwordHash: hashPassword(data.password),
      name: data.name,
      city: data.city,
      address: data.address,
      lat: coords.lat,
      lng: coords.lng,
      diet: normalizeDiet(data.diet),
      allergens: data.allergens,
      budget: data.budget,
    })
    .returning();

  const token = await createSession(user.id);
  return c.json({ token, user });
});

authRoutes.post("/api/auth/login", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user || !user.passwordHash || !verifyPassword(String(body.password || ""), user.passwordHash)) {
    return c.json({ error: "Invalid email or password" }, 401);
  }

  const token = await createSession(user.id);
  return c.json({ token, user });
});

// Optional Gmail/Email OTP endpoints for web UI (never required for /api/eval/token)
authRoutes.post("/api/auth/request-otp", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return c.json({ error: "Valid email required" }, 400);
  }

  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.insert(emailOtps).values({ email, code, expiresAt });
  console.log(`[OTP] ${email} -> ${code}`);

  return c.json({
    sent: true,
    message: "6-digit OTP generated (check server console in local mode)",
    devOtp: code,
  });
});

authRoutes.post("/api/auth/verify-otp", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const code = String(body.code || "").trim();

  const [otp] = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, email),
        eq(emailOtps.code, code),
        gt(emailOtps.expiresAt, new Date())
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1);

  if (!otp) {
    return c.json({ error: "Invalid or expired OTP" }, 400);
  }

  await db.delete(emailOtps).where(eq(emailOtps.email, email));
  return c.json({ verified: true });
});

authRoutes.get("/api/auth/me", requireAuth, async (c) => {
  return c.json({ user: c.get("user") });
});

authRoutes.patch("/api/auth/me", requireAuth, async (c) => {
  const user = c.get("user");
  const body = await c.req.json().catch(() => ({}));

  const city = body.city ?? user.city;
  const coords = CITY_CENTERS[city] || CITY_CENTERS.Bengaluru;

  const [updated] = await db
    .update(users)
    .set({
      name: body.name ?? user.name,
      city,
      address: body.address ?? user.address,
      lat: coords.lat,
      lng: coords.lng,
      diet: body.diet ? normalizeDiet(body.diet) : user.diet,
      allergens: Array.isArray(body.allergens) ? body.allergens : user.allergens,
      budget: body.budget ? Number(body.budget) : user.budget,
    })
    .where(eq(users.id, user.id))
    .returning();

  invalidateUserCache(user.id);
  return c.json({ user: updated });
});

// Required Automated Grading Contract:
// POST /api/eval/token -> {"diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500}
const evalTokenSchema = z.object({
  diet: z.string().default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().default("Bengaluru"),
  budget: z.number().int().positive().default(500),
});

authRoutes.post("/api/eval/token", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = evalTokenSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.flatten() }, 400);
  }

  const { diet, allergens, city, budget } = parsed.data;
  const coords = CITY_CENTERS[city] || CITY_CENTERS.Bengaluru;

  const [user] = await db
    .insert(users)
    .values({
      name: `Eval User (${city})`,
      city,
      address: `${city} Center`,
      lat: coords.lat,
      lng: coords.lng,
      diet: normalizeDiet(diet),
      allergens,
      budget,
    })
    .returning();

  const token = await createSession(user.id);
  return c.json({ token });
});

export default authRoutes;
