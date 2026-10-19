import {
  adminServices,
  withMaintenanceCredentials,
} from "../src/lib/firebase/admin";
import { runAttachmentReconciliation } from "../src/lib/files/reconciliation";
import { attachmentBucket } from "../src/lib/files/storage";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => !["--apply", "--adc"].includes(arg)))
    throw new Error("Unsupported reconciliation argument");
  // Hard process bound even if an SDK request hangs; leave the lease for crash recovery.
  const watchdog = setTimeout(() => {
    console.error(JSON.stringify({ event: "reconciliation_hard_timeout" }));
    process.exit(1);
  }, 15 * 60_000);
  watchdog.unref();
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  try {
    const run = async () => {
      const db = adminServices().db;
      try {
        // Validate the explicit bucket/emulator configuration even if no journals are due.
        attachmentBucket();
        return await runAttachmentReconciliation({
          db,
          apply: args.includes("--apply"),
          signal: controller.signal,
        });
      } finally {
        await db.terminate();
      }
    };
    const result = await (args.includes("--adc")
      ? withMaintenanceCredentials(run)
      : run());
    if (!["succeeded", "locked"].includes(result.status)) process.exitCode = 1;
  } finally {
    clearTimeout(watchdog);
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
  }
}
main().catch(() => {
  console.error(
    JSON.stringify({
      event: "reconciliation_command_failed",
      reason: "Check arguments, private server configuration, IAM and indexes",
    }),
  );
  process.exitCode = 1;
});
