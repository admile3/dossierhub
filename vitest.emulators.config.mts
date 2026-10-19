import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: {
    alias: [
      {
        find: "@/lib/firebase/admin",
        replacement: fileURLToPath(
          new URL("./integration/reconciliation/admin.ts", import.meta.url),
        ),
      },
      {
        find: "server-only",
        replacement: fileURLToPath(
          new URL(
            "./integration/reconciliation/server-only.ts",
            import.meta.url,
          ),
        ),
      },
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
  },
  test: {
    environment: "node",
    include: ["integration/reconciliation/**/*.test.ts"],
    setupFiles: ["./integration/reconciliation/setup.ts"],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
