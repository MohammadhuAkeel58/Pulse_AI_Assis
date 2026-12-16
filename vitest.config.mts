import { defineConfig } from "vitest/config";
import path from "node:path";

// Tests use their own database ("pulse_test"), never the real one.
const TEST_DB = "postgresql://pulse:pulse_local_dev@127.0.0.1:5433/pulse_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    env: { DATABASE_URL: TEST_DB, AI_API_KEY: "", OPENAI_API_KEY: "" },
    globalSetup: "./tests/global-setup.ts",
    fileParallelism: false,
  },
});
