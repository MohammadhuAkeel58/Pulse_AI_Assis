import { PgBoss } from "pg-boss";

// Background job queue, stored in our Postgres database (pg-boss).
export const QUEUES = {
  incoming: "incoming-message", // decide the reply for one customer message
  send: "send-reply", // send one saved reply to the channel
} as const;

export type IncomingJob = { messageId: string };
export type SendJob = { messageId: string };

let boss: PgBoss | null = null;
let starting: Promise<PgBoss> | null = null;

export function getBoss(): Promise<PgBoss> {
  if (boss) return Promise.resolve(boss);
  starting ??= (async () => {
    const b = new PgBoss(process.env.DATABASE_URL!);
    b.on("error", (err) => console.error("Queue error:", err.message));
    await b.start();
    for (const name of Object.values(QUEUES)) {
      if (!(await b.getQueue(name))) {
        // Retry failures: 5 times, waiting longer each time (5s, 10s, 20s...).
        await b.createQueue(name, { retryLimit: 5, retryDelay: 5, retryBackoff: true });
      }
    }
    boss = b;
    return b;
  })();
  return starting;
}

export async function enqueueIncoming(messageId: string) {
  const b = await getBoss();
  await b.send(QUEUES.incoming, { messageId } satisfies IncomingJob, { singletonKey: messageId });
}

export async function enqueueSend(messageId: string) {
  const b = await getBoss();
  await b.send(QUEUES.send, { messageId } satisfies SendJob, { singletonKey: messageId });
}
