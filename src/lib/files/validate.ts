import "server-only";
import { fileTypeFromBuffer } from "file-type";
import {
  attachmentTypes,
  MAX_ATTACHMENT_BYTES,
  extension,
} from "@/schemas/attachment";
export class AttachmentError extends Error {
  constructor(
    public status: 400 | 404 | 409 | 413 | 503,
    message: string,
  ) {
    super(message);
  }
}
export async function validateAttachmentBytes(
  bytes: Buffer,
  filename: string,
  declaredSize: number,
) {
  if (bytes.length > MAX_ATTACHMENT_BYTES)
    throw new AttachmentError(413, "The file exceeds 25 MB.");
  if (!bytes.length || bytes.length !== declaredSize)
    throw new AttachmentError(
      400,
      "The uploaded file size does not match. Upload the file again.",
    );
  const ext = extension(filename);
  let detected;
  try {
    detected = await fileTypeFromBuffer(bytes);
  } catch {
    throw new AttachmentError(
      400,
      "The file contents could not be verified as a supported file type.",
    );
  }
  if (!ext || !detected || detected.mime !== attachmentTypes[ext])
    throw new AttachmentError(
      400,
      "The file contents do not match an allowed file type.",
    );
  return detected.mime;
}
