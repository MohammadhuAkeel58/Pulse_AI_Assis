// Creates a staff login, or sets a new password for an existing one.
// Run:  npm run create-user
// The password is typed hidden and never shown or saved in plain text.
import readline from "node:readline";
import { db } from "../src/lib/db";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/lib/auth/password";

function ask(question: string, hidden = false): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    // Print the question, but not the characters typed after it.
    const rlAny = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let shown = false;
    rlAny._writeToOutput = (s: string) => {
      if (!shown) {
        rlAny.output.write(s);
        shown = true;
      } else if (s.includes("\n")) rlAny.output.write("\n");
    };
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    }),
  );
}

async function main() {
  const slug = process.env.DEFAULT_BUSINESS_SLUG || "pulse";
  const business =
    (await db.business.findUnique({ where: { slug } })) ??
    (await db.business.create({ data: { slug, name: "Pulse International" } }));

  const email = (await ask("Email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That does not look like an email address.");

  const existing = await db.user.findUnique({ where: { email } });
  if (existing && existing.businessId !== business.id) throw new Error("This email belongs to another business.");
  const name = existing ? existing.name : (await ask("Your name: ")).trim();

  const password = await ask(`Password (at least ${MIN_PASSWORD_LENGTH} characters, hidden): `, true);
  if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  if ((await ask("Type it again: ", true)) !== password) throw new Error("The two passwords are different.");

  const passwordHash = await hashPassword(password);
  if (existing) {
    // New password: log out every browser that used the old one.
    await db.$transaction([
      db.user.update({ where: { id: existing.id }, data: { passwordHash } }),
      db.session.deleteMany({ where: { userId: existing.id } }),
    ]);
    console.log(`Password changed for ${email}.`);
  } else {
    await db.user.create({ data: { businessId: business.id, email, name, passwordHash } });
    console.log(`Login created for ${email} (${business.name}).`);
  }
}

main()
  .catch((err) => {
    console.error("Error:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
