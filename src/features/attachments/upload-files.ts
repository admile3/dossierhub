import {
  attachmentIdSchema,
  extension,
  MAX_ATTACHMENT_BYTES,
} from "@/schemas/attachment";
export function fileSelectionError(files: File[]) {
  return files.some(
    (file) =>
      !extension(file.name) ||
      file.size === 0 ||
      file.size > MAX_ATTACHMENT_BYTES,
  )
    ? "Choose PDF, DOCX, PPTX, PNG, or JPEG files, up to 25 MB each."
    : "";
}
/** Browser-only retry state. Never persisted, logged, or treated as authorization. */
export type UploadAttempt = {
  id?: string;
  grant?: { fields: Record<string, string>; url: string };
  transferred?: boolean;
  complete?: boolean;
  uncertain?: boolean;
};
export type UploadResult = {
  uploaded: File[];
  failures: { file: File; message: string }[];
};
/** Same private reserve → signed transfer → verification pipeline; retries retain identity. */
export async function uploadEvidence(
  recordId: string,
  files: File[],
  progress: (message: string) => void,
  attempts = new Map<File, UploadAttempt>(),
): Promise<UploadResult> {
  const error = fileSelectionError(files);
  if (error) throw new Error(error);
  const base = `/api/academic-records/${recordId}/attachments`;
  const result: UploadResult = { uploaded: [], failures: [] };
  async function json(url: string, options: RequestInit) {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.error ?? "The attachment operation failed.");
    return body;
  }
  for (const [index, file] of files.entries()) {
    const attempt = attempts.get(file) ?? {};
    const retry = attempts.has(file);
    attempts.set(file, attempt);
    try {
      if (attempt.complete) {
        result.uploaded.push(file);
        continue;
      }
      if (attempt.uncertain)
        throw new Error(
          "The reservation response was lost. Inspect the saved record before selecting this file again; automatic reservation retry is blocked.",
        );
      // A lost completion response may already have committed ready metadata.
      if (retry && attempt.id) {
        const item = await json(`${base}/${attempt.id}`, { method: "GET" });
        if (item.state === "ready") {
          attempt.complete = true;
          result.uploaded.push(file);
          continue;
        }
        if (!["pending", "finalizing"].includes(item.state))
          throw new Error(
            "This upload needs deletion/recovery on the saved record before selecting the file again.",
          );
      }
      if (!attempt.id) {
        progress(
          `File ${index + 1} of ${files.length}: preparing ${file.name}…`,
        );
        // Once sent, an unconfirmed reservation must not be silently duplicated.
        attempt.uncertain = true;
        const reservation = await json(base, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, size: file.size }),
        });
        const identity = attachmentIdSchema.safeParse(reservation.id);
        if (!identity.success)
          throw Error(
            "The upload reservation could not be confirmed. Inspect the saved record before retrying.",
          );
        attempt.id = identity.data;
        attempt.uncertain = false;
        if (
          !reservation.upload ||
          typeof reservation.upload.url !== "string" ||
          !reservation.upload.fields ||
          typeof reservation.upload.fields !== "object"
        )
          throw Error("Upload grant unavailable. Inspect the saved record.");
        attempt.grant = reservation.upload;
      }
      if (!attempt.transferred) {
        if (!attempt.grant)
          throw new Error(
            "Upload grant unavailable. Inspect the saved record.",
          );
        const data = new FormData();
        for (const [key, value] of Object.entries(attempt.grant.fields))
          data.append(key, value);
        data.append("file", file);
        progress(
          `File ${index + 1} of ${files.length}: uploading ${file.name}…`,
        );
        const transfer = await fetch(attempt.grant.url, {
          method: "POST",
          body: data,
          credentials: "omit",
        });
        if (!transfer.ok)
          throw new Error(
            "File transfer failed. Retry uses this same reservation; if its grant has expired, delete the incomplete upload before reselecting.",
          );
        attempt.transferred = true;
      }
      progress(`File ${index + 1} of ${files.length}: verifying ${file.name}…`);
      await json(`${base}/${attempt.id}/complete`, { method: "POST" });
      attempt.complete = true;
      result.uploaded.push(file);
    } catch (error) {
      result.failures.push({
        file,
        message: `${file.name}: ${error instanceof Error ? error.message : "Upload failed."} ${attempt.id ? "The incomplete upload is tracked on the saved record; retry verification or delete it before selecting the file again." : "The reservation was not confirmed. Check the saved record before selecting the file again."}`,
      });
    }
  }
  return result;
}
