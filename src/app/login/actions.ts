"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { checkLogin, createSession, deleteSession, SESSION_COOKIE } from "@/lib/auth/session";

// Only allow going back to a page on this dashboard (never another website).
function safeNext(value: FormDataEntryValue | null) {
  const next = String(value ?? "/");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}

export async function login(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const result = await checkLogin(db, String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  if (!result.ok) {
    redirect(`/login?error=${result.reason}&next=${encodeURIComponent(next)}`);
  }
  const { token, expiresAt } = await createSession(db, result.user);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  redirect(next);
}

export async function logout() {
  const store = await cookies();
  await deleteSession(db, store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
