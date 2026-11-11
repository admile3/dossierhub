import "server-only";
import { getStorage } from "firebase-admin/storage";
import { adminApp } from "@/lib/firebase/admin";
export function attachmentBucket() {
  const name = process.env.FIREBASE_ADMIN_STORAGE_BUCKET;
  if (!name || name.includes("/") || name.includes(":"))
    throw new Error("Attachment bucket is not configured");
  if (
    process.env.NODE_ENV === "production" &&
    (![
      "dossierhub-6a2e3.firebasestorage.app",
      "dossierhub-6a2e3.appspot.com",
    ].includes(name) ||
      process.env.STORAGE_EMULATOR_HOST ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST)
  )
    throw new Error("Production attachment storage configuration is invalid");
  return getStorage(adminApp()).bucket(name);
}
export function attachmentPaths(uid: string, recordId: string, id: string) {
  const base = `users/${uid}/academicRecords/${recordId}/attachments/${id}`;
  return {
    base,
    staging: `attachment-staging/${base}/upload`,
    final: `${base}/versions/1`,
  };
}
/** Delete all live/noncurrent generations in a trusted prefix, bounded per pass. */
export async function removeAttachmentObjects(prefix: string) {
  const [files, next] = await attachmentBucket().getFiles({
    prefix,
    versions: true,
    autoPaginate: false,
    maxResults: 100,
  });
  const results = await Promise.allSettled(
    files.map((file) => file.delete({ ignoreNotFound: true })),
  );
  if (next || results.some((result) => result.status === "rejected"))
    throw new Error("Attachment cleanup needs retry");
}

export async function privateAttachmentBucket() {
  const bucket = attachmentBucket();
  const [metadata] = await bucket.getMetadata();
  if (
    metadata.iamConfiguration?.publicAccessPrevention !== "enforced" ||
    !metadata.iamConfiguration?.uniformBucketLevelAccess?.enabled
  ) {
    throw new Error(
      "Private attachment storage requires enforced public-access prevention and uniform bucket-level access",
    );
  }
  return bucket;
}
