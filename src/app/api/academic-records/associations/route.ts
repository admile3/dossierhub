import { listAssociationCatalog } from "@/lib/data/record-associations";
import { handleRecordRequest, RecordRequestError } from "@/lib/http/records";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  return handleRecordRequest(async () => {
    const parameters = new URL(request.url).searchParams;
    if ([...parameters.keys()].some((key) => parameters.getAll(key).length > 1))
      throw new RecordRequestError(
        400,
        "Repeated query parameters are not allowed.",
      );
    return listAssociationCatalog(Object.fromEntries(parameters));
  });
}
