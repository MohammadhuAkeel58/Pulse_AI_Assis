import { cache } from "react";
import { db } from "./db";

// There is no login yet, so the dashboard always works on one business.
// Later (SaaS), this will come from the logged-in user's account instead.
const DEFAULT_SLUG = process.env.DEFAULT_BUSINESS_SLUG || "pulse";

// cache(): looked up once per page view, even if several parts ask.
export const getCurrentBusiness = cache(async () => {
  const existing = await db.business.findUnique({ where: { slug: DEFAULT_SLUG } });
  if (existing) return existing;
  try {
    return await db.business.create({ data: { slug: DEFAULT_SLUG, name: "Pulse International" } });
  } catch (err) {
    // Another request created it at the same moment: just read it.
    if ((err as { code?: string }).code === "P2002") {
      return db.business.findUniqueOrThrow({ where: { slug: DEFAULT_SLUG } });
    }
    throw err;
  }
});
