import "server-only";
import { recordResponse, handleRecordRequest } from "./records";
import { AttachmentError } from "@/lib/files/validate";
export async function handleAttachmentRequest(
  operation: () => Promise<unknown>,
  status = 200,
) {
  try {
    const result = await operation();
    return result instanceof Response ? result : recordResponse(result, status);
  } catch (error) {
    if (error instanceof AttachmentError)
      return recordResponse({ error: error.message }, error.status);
    return handleRecordRequest(async () => {
      throw error;
    });
  }
}
