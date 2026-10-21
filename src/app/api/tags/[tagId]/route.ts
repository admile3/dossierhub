import { changeTag } from "@/lib/data/tags";
import { handleTagRequest } from "@/lib/http/tags";
import { recordRequestBody } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ tagId: string }> },
) {
  return handleTagRequest(async () =>
    changeTag((await context.params).tagId, await recordRequestBody(request)),
  );
}
