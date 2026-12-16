import type { Channel, PrismaClient } from "@prisma/client";

// Which business a channel account (e.g. a WhatsApp phone number ID) belongs to.
// Today: one business, matched against .env. Later (SaaS): a table of
// connected accounts per business.
export async function findBusinessForAccount(db: PrismaClient, channel: Channel, accountId: string) {
  const ours =
    channel === "WHATSAPP"
      ? process.env.WHATSAPP_PHONE_NUMBER_ID
      : channel === "MESSENGER"
        ? process.env.MESSENGER_PAGE_ID
        : undefined;
  if (!ours || accountId !== ours) return null;
  const slug = process.env.DEFAULT_BUSINESS_SLUG || "pulse";
  return (
    (await db.business.findUnique({ where: { slug } })) ??
    db.business.upsert({ where: { slug }, update: {}, create: { slug, name: "Pulse International" } })
  );
}
