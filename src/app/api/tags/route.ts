import { createTag, listTags } from "@/lib/data/tags";
import { handleTagRequest } from "@/lib/http/tags";
import { recordRequestBody, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleTagRequest(async () => {
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length !== 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    return listTags(Object.fromEntries(params));
  });
}
export async function POST(request: Request) {
  return handleTagRequest(
    async () => createTag(await recordRequestBody(request)),
    201,
  );
}
