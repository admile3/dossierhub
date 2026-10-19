import { Timestamp } from "firebase-admin/firestore";
import { adminServices } from "../src/lib/firebase/admin";
import { reconcileAttachment } from "../src/lib/files/lifecycle";
import { attachmentIdSchema } from "../src/schemas/attachment";
import { recordIdSchema } from "../src/schemas/record";

// Privileged operator command. Dry-run by default; never called by application users.
async function main() {
  const apply = process.argv.includes("--apply");
  const db = adminServices().db;
  const snapshot = await db
    .collectionGroup("attachments")
    .where("cleanupAfter", "<=", Timestamp.now())
    .orderBy("cleanupAfter")
    .limit(100)
    .get();
  let failures = 0;
  for (const doc of snapshot.docs) {
    const parts = doc.ref.path.split("/");
    if (
      parts.length !== 6 ||
      parts[0] !== "users" ||
      parts[2] !== "academicRecords" ||
      parts[4] !== "attachments" ||
      !recordIdSchema.safeParse(parts[3]).success ||
      !attachmentIdSchema.safeParse(parts[5]).success
    ) {
      failures++;
      continue;
    }
    if (!apply) {
      console.log(`Would reconcile ${doc.ref.path}`);
      continue;
    }
    try {
      await reconcileAttachment({
        uid: parts[1],
        recordId: parts[3],
        id: parts[5],
        ref: doc.ref,
      });
    } catch {
      failures++;
      console.error(`Cleanup failed for ${doc.ref.path}; retry scheduled`);
      await doc.ref
        .update({
          cleanupAfter: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
        })
        .catch(() => undefined);
    }
  }
  console.log(
    `${apply ? "Processed" : "Inspected"} ${snapshot.size} attachment journals; ${failures} failures. Batch limit: 100. Repeat for remaining due entries.`,
  );
  if (failures) process.exitCode = 1;
}
main().catch(() => {
  console.error(
    "Attachment reconciliation could not start. Check private server configuration and indexes.",
  );
  process.exitCode = 1;
});
