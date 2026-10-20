import "server-only";
import { ZodError } from "zod";
import { WorkspaceAccessError } from "@/lib/data/academic-workspaces";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { RecordRequestError, recordResponse } from "./records";
export async function handleWorkspaceRequest(
  operation: () => Promise<unknown>,
  status = 200,
) {
  try {
    return recordResponse(await operation(), status);
  } catch (error) {
    if (
      error instanceof WorkspaceAccessError ||
      error instanceof RecordRequestError
    )
      return recordResponse({ error: error.message }, error.status);
    if (error instanceof AccountUnavailableError)
      return recordResponse({ error: "This account is unavailable." }, 403);
    if (error instanceof ZodError)
      return recordResponse(
        { error: "Check the workspace fields and try again." },
        400,
      );
    return recordResponse(
      {
        error:
          "Academic workspaces are temporarily unavailable. Please try again.",
      },
      503,
    );
  }
}
