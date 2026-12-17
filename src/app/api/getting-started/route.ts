import { currentSession } from "@/lib/auth/session";
import { saveGettingStarted } from "@/lib/data/user-profile";
import { handleWorkspaceRequest } from "@/lib/http/workspaces";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
import { progressSchema } from "@/schemas/getting-started";
import { z } from "zod";
export async function PATCH(request: Request) {
  return handleWorkspaceRequest(async () => {
    const identity = await currentSession();
    if (!identity) throw new RecordRequestError(401, "Please sign in.");
    const result = z
      .object({ progress: progressSchema })
      .strict()
      .safeParse(await recordRequestBody(request));
    if (!result.success || result.data.progress === "welcome")
      throw new RecordRequestError(400, "Invalid guide progress.");
    return saveGettingStarted(identity, result.data.progress);
  });
}
