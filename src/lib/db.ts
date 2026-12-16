import { PrismaClient } from "@prisma/client";

// One shared database connection (Next.js reloads code in development,
// so we keep the client on globalThis to avoid opening many connections).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
