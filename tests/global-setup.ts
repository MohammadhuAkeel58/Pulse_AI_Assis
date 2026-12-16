import { execSync } from "node:child_process";

// Creates the test database (if needed) and applies all migrations to it.
export default function setup() {
  execSync(
    `docker compose exec -T db psql -U pulse -d pulse -tc "SELECT 1 FROM pg_database WHERE datname='pulse_test'" | grep -q 1 || docker compose exec -T db psql -U pulse -d pulse -c "CREATE DATABASE pulse_test"`,
    { stdio: "inherit", shell: "/bin/sh" },
  );
  execSync("npx prisma migrate deploy", {
    stdio: "ignore",
    env: { ...process.env, DATABASE_URL: "postgresql://pulse:pulse_local_dev@127.0.0.1:5433/pulse_test" },
  });
}
