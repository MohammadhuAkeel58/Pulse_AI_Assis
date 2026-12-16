import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "../db";
import { findSession, SESSION_COOKIE } from "./session";

// For the dashboard only (uses Next.js cookies). Looked up once per page view.
export const getSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return findSession(db, token);
});

// Every dashboard page and action goes through this: no login, no data.
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
