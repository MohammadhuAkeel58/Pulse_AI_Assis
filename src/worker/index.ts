// Background worker: answers queued customer messages and sends the replies.
// Run with:  npm run worker
import { db } from "../lib/db";
import { enqueueIncoming, enqueueSend, getBoss, QUEUES, type IncomingJob, type SendJob } from "../jobs/queue";
import { handleIncoming, handleSend } from "../jobs/handlers";

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL in .env");
  process.exit(1);
}

async function main() {
  const boss = await getBoss();

  // One message at a time, so two quick messages from the same customer are
  // answered in order (enough for one business; we can scale this later).
  await boss.work<IncomingJob>(QUEUES.incoming, { batchSize: 1, localConcurrency: 1, pollingIntervalSeconds: 1 }, async ([job]) => {
    const { replyMessageId } = await handleIncoming(db, job.data.messageId);
    if (replyMessageId) await enqueueSend(replyMessageId);
  });

  await boss.work<SendJob>(QUEUES.send, { batchSize: 1, localConcurrency: 1, pollingIntervalSeconds: 1 }, async ([job]) => {
    const result = await handleSend(db, job.data.messageId);
    console.log(`Reply ${job.data.messageId}: ${result}`);
  });

  // Pick up anything left over from a crash or restart (last 24 hours only).
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [unanswered, unsent] = await Promise.all([
    db.message.findMany({
      where: { sender: "CUSTOMER", handledAt: null, createdAt: { gte: since }, conversation: { channel: { not: "TEST" } } },
      select: { id: true },
    }),
    db.message.findMany({ where: { delivery: "PENDING", createdAt: { gte: since } }, select: { id: true } }),
  ]);
  for (const m of unanswered) await enqueueIncoming(m.id);
  for (const m of unsent) await enqueueSend(m.id);
  if (unanswered.length || unsent.length) {
    console.log(`Re-queued ${unanswered.length} unanswered and ${unsent.length} unsent messages.`);
  }
  console.log("Worker running. Waiting for messages...");

  for (const sig of ["SIGINT", "SIGTERM"] as const) {
    process.on(sig, () => {
      boss.stop().finally(() => process.exit(0));
    });
  }
}

main().catch((err) => {
  console.error("Worker could not start:", err instanceof Error ? err.message : err);
  process.exit(1);
});
