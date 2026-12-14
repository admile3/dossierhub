import "server-only";
import { TagAccessError } from "@/lib/data/tags";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { isSameOrigin } from "@/lib/auth/origin";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";

export class RecordRequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function recordRequestBody(request: Request) {
  if (!isSameOrigin(request))
    throw new RecordRequestError(403, "Request origin is not allowed.");
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    throw new RecordRequestError(415, "Expected JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw new RecordRequestError(400, "Missing request body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 128000) {
      await reader.cancel();
      throw new RecordRequestError(413, "Request is too large.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new RecordRequestError(400, "Invalid JSON.");
  }
}
export function recordResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}
export async function handleRecordRequest(
  operation: () => Promise<unknown>,
  status = 200,
) {
  try {
    return recordResponse(await operation(), status);
  } catch (error) {
    if (
      error instanceof TagAccessError ||
      error instanceof RecordAccessError ||
      error instanceof RecordRequestError
    )
      return recordResponse({ error: error.message }, error.status);
    if (error instanceof AccountUnavailableError)
      return recordResponse({ error: "This account is unavailable." }, 403);
    if (error instanceof ZodError)
      return recordResponse(
        {
          error: "Check the record fields and try again.",
          fields: error.flatten().fieldErrors,
        },
        400,
      );
    return recordResponse(
      { error: "The library is temporarily unavailable. Please try again." },
      503,
    );
  }
}
