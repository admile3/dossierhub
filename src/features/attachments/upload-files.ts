import { extension, MAX_ATTACHMENT_BYTES } from "@/schemas/attachment";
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
export type UploadResult = {
  uploaded: File[];
  failures: { file: File; message: string }[];
};
/** Same private reserve → signed transfer → server verification flow for both entry points. */
export async function uploadEvidence(
  recordId: string,
  files: File[],
  progress: (message: string) => void,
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
    let reserved = false;
    try {
      progress(`File ${index + 1} of ${files.length}: preparing ${file.name}…`);
      const reservation = await json(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, size: file.size }),
      });
      reserved = true;
      const data = new FormData();
      for (const [key, value] of Object.entries(reservation.upload.fields))
        data.append(key, String(value));
      data.append("file", file);
      progress(`File ${index + 1} of ${files.length}: uploading ${file.name}…`);
      const transfer = await fetch(reservation.upload.url, {
        method: "POST",
        body: data,
        credentials: "omit",
      });
      if (!transfer.ok) throw new Error("File transfer failed.");
      progress(`File ${index + 1} of ${files.length}: verifying ${file.name}…`);
      await json(`${base}/${reservation.id}/complete`, { method: "POST" });
      result.uploaded.push(file);
    } catch (error) {
      result.failures.push({
        file,
        message: `${file.name}: ${error instanceof Error ? error.message : "Upload failed."} ${reserved ? "The incomplete upload is tracked on the saved record; retry verification or delete it before selecting the file again." : "The reservation was not confirmed. Check the saved record before selecting the file again."}`,
      });
    }
  }
  return result;
}
