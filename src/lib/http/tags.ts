import "server-only";
import { TagAccessError } from "@/lib/data/tags";
import { handleRecordRequest, recordResponse } from "./records";
export async function handleTagRequest(
  operation: () => Promise<unknown>,
  status = 200,
) {
  try {
    return recordResponse(await operation(), status);
  } catch (error) {
    if (error instanceof TagAccessError)
      return recordResponse({ error: error.message }, error.status);
    return handleRecordRequest(async () => {
      throw error;
    });
  }
}
