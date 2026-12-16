import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db, makeBusiness } from "./helpers";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkLogin, createSession, deleteSession, findSession } from "@/lib/auth/session";

const created: string[] = [];
afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

async function staff(password = "correct horse battery") {
  const business = await makeBusiness("Auth");
  created.push(business.id);
  const email = `${randomUUID()}@example.com`;
  const user = await db.user.create({ data: { businessId: business.id, email, passwordHash: await hashPassword(password) } });
  return { business, user, email, password };
}

describe("passwords", () => {
  it("stores a hash, never the password, and checks it", async () => {
    const h = await hashPassword("my secret pw 1");
    expect(h).not.toContain("my secret pw 1");
    expect(h).not.toBe(await hashPassword("my secret pw 1")); // random salt each time
    expect(await verifyPassword("my secret pw 1", h)).toBe(true);
    expect(await verifyPassword("my secret pw 2", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("login", () => {
  it("accepts the right password, any email case", async () => {
    const s = await staff();
    expect(await checkLogin(db, s.email.toUpperCase(), s.password)).toMatchObject({ ok: true, user: { id: s.user.id } });
  });

  it("rejects wrong passwords and unknown emails the same way", async () => {
    const s = await staff();
    expect(await checkLogin(db, s.email, "wrong password")).toEqual({ ok: false, reason: "invalid" });
    expect(await checkLogin(db, "nobody@example.com", "whatever")).toEqual({ ok: false, reason: "invalid" });
  });

  it("locks an email for 15 minutes after 5 wrong tries, even with the right password", async () => {
    const s = await staff();
    const now = Date.now();
    for (let i = 0; i < 4; i++) expect((await checkLogin(db, s.email, "nope", now)).ok).toBe(false);
    expect(await checkLogin(db, s.email, "nope", now)).toEqual({ ok: false, reason: "locked" });
    expect(await checkLogin(db, s.email, s.password, now)).toEqual({ ok: false, reason: "locked" });
    expect((await checkLogin(db, s.email, s.password, now + 16 * 60 * 1000)).ok).toBe(true);
  });
});

describe("sessions", () => {
  it("finds the user and their own business, and stores only a hash of the key", async () => {
    const s = await staff();
    const { token } = await createSession(db, s.user);
    const found = await findSession(db, token);
    expect(found?.user.id).toBe(s.user.id);
    expect(found?.business.id).toBe(s.business.id);
    expect(await db.session.count({ where: { tokenHash: token } })).toBe(0);
  });

  it("rejects missing, made-up, expired and logged-out keys", async () => {
    const s = await staff();
    expect(await findSession(db, undefined)).toBeNull();
    expect(await findSession(db, "made-up")).toBeNull();

    const old = await createSession(db, s.user, new Date(Date.now() - 8 * 24 * 3600 * 1000));
    expect(await findSession(db, old.token)).toBeNull();

    const { token } = await createSession(db, s.user);
    await deleteSession(db, token);
    expect(await findSession(db, token)).toBeNull();
  });

  it("staff of one business never get another business", async () => {
    const a = await staff();
    const b = await staff();
    const { token } = await createSession(db, a.user);
    expect((await findSession(db, token))?.business.id).not.toBe(b.business.id);
  });
});
