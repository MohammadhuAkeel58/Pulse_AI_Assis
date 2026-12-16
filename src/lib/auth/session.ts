import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { hashPassword, verifyPassword } from "./password";

// Plain functions (no Next.js), so they can be tested and used by scripts.

export const SESSION_COOKIE = "pulse_session";
export const SESSION_DAYS = 7;

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export async function createSession(db: PrismaClient, user: { id: string; businessId: string }, now = new Date()) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.session.create({ data: { tokenHash: sha256(token), userId: user.id, businessId: user.businessId, expiresAt } });
  return { token, expiresAt };
}

// Returns the logged-in user and their business, or null.
export async function findSession(db: PrismaClient, token: string | undefined, now = new Date()) {
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true, business: true },
  });
  if (!session) return null;
  if (session.expiresAt <= now || session.user.businessId !== session.businessId) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return { user: session.user, business: session.business };
}

export async function deleteSession(db: PrismaClient, token: string | undefined) {
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
}

// ---- Login with simple protection against password guessing ----

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const fails = new Map<string, { count: number; until: number }>();

// A real hash, so a wrong email takes as long as a wrong password.
let dummyHash: Promise<string> | null = null;

export type LoginResult =
  | { ok: true; user: { id: string; businessId: string } }
  | { ok: false; reason: "invalid" | "locked" };

export async function checkLogin(db: PrismaClient, emailRaw: string, password: string, now = Date.now()): Promise<LoginResult> {
  const email = emailRaw.trim().toLowerCase();
  const f = fails.get(email);
  if (f && f.count >= MAX_FAILS && f.until > now) return { ok: false, reason: "locked" };

  const user = await db.user.findUnique({ where: { email } });
  dummyHash ??= hashPassword("not-a-real-password");
  const good = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (user && good) {
    fails.delete(email);
    return { ok: true, user };
  }
  const count = f && f.until > now ? f.count + 1 : 1;
  fails.set(email, { count, until: now + LOCK_MS });
  return { ok: false, reason: count >= MAX_FAILS ? "locked" : "invalid" };
}
