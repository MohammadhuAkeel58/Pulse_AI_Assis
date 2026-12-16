import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getSession } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { toggleAi } from "./actions";
import { logout } from "./login/actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pulse Assistant",
  description: "AI customer assistant dashboard",
};

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/inbox", label: "Inbox" },
  { href: "/leads", label: "Leads" },
  { href: "/test-chat", label: "Test chat" },
  { href: "/questions", label: "Questions" },
  { href: "/products", label: "Products" },
  { href: "/knowledge", label: "Knowledge" },
  { href: "/settings", label: "AI settings" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    // Not logged in: only the login page shows (no menu, no business data).
    return (
      <html lang="en" className="h-full">
        <body className="min-h-full bg-slate-50 text-slate-900 antialiased">{children}</body>
      </html>
    );
  }
  const { business, user } = session;
  const waiting = await db.conversation.count({ where: { businessId: business.id, state: "HUMAN_PENDING" } });
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-slate-50 text-slate-900 antialiased">
        <div className="flex min-h-screen">
          <aside className="w-56 shrink-0 border-r border-slate-200 bg-white p-4">
            <div className="mb-6">
              <div className="text-sm text-slate-500">Assistant for</div>
              <div className="font-semibold">{business.name}</div>
            </div>
            <nav className="flex flex-col gap-1">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-3 py-2 text-sm hover:bg-slate-100">
                  {n.label}
                  {n.href === "/inbox" && waiting > 0 && (
                    <span className="ml-2 rounded-full bg-amber-500 px-1.5 text-xs font-medium text-white">{waiting}</span>
                  )}
                </Link>
              ))}
            </nav>
            <form action={toggleAi} className="mt-8 rounded-lg border border-slate-200 p-3">
              <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">AI replies</div>
              <div className="mb-3 flex items-center gap-2 text-sm">
                <span className={`h-2.5 w-2.5 rounded-full ${business.aiEnabled ? "bg-emerald-500" : "bg-red-500"}`} />
                {business.aiEnabled ? "On" : "Off (no AI replies)"}
              </div>
              <button className="w-full rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700">
                Turn AI {business.aiEnabled ? "off" : "on"}
              </button>
            </form>
            <form action={logout} className="mt-6 text-xs text-slate-500">
              <div className="truncate">{user.name || user.email}</div>
              <button className="mt-1 underline hover:text-slate-900">Log out</button>
            </form>
          </aside>
          <main className="flex-1 p-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
