import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  academicRecordInputSchema,
  recordIdSchema,
  type RecordListQuery,
} from "@/schemas/record";

const cursorSchema = z
  .object({
    version: z.literal(1),
    scope: z.string().regex(/^[a-f0-9]{64}$/),
    value: z.string().min(1).max(300),
    id: recordIdSchema,
    issuedAt: z.number().int().nonnegative(),
  })
  .strict();
function scope(uid: string, query: RecordListQuery) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        uid,
        query.status,
        query.category ?? "",
        query.sort,
        query.tag ?? "",
        query.keyword.toLocaleLowerCase("en"),
      ]),
    )
    .digest("hex");
}
export function encodeRecordCursor(
  uid: string,
  query: RecordListQuery,
  value: string,
  id: string,
) {
  return Buffer.from(
    JSON.stringify({
      version: 1,
      scope: scope(uid, query),
      value,
      id,
      issuedAt: Date.now(),
    }),
  ).toString("base64url");
}
export function decodeRecordCursor(uid: string, query: RecordListQuery) {
  if (!query.cursor) return null;
  try {
    const bytes = Buffer.from(query.cursor, "base64url");
    if (bytes.toString("base64url") !== query.cursor) throw new Error();
    const cursor = cursorSchema.parse(JSON.parse(bytes.toString("utf8")));
    if (cursor.scope !== scope(uid, query)) throw new Error();
    if (
      cursor.issuedAt > Date.now() ||
      Date.now() - cursor.issuedAt > 60 * 60 * 1000
    )
      throw new Error();
    if (
      query.sort !== "title" &&
      !academicRecordInputSchema.shape.accomplishmentDate.safeParse(
        cursor.value,
      ).success
    )
      throw new Error();
    return cursor;
  } catch {
    throw new Error("Invalid library cursor. Restart the search.");
  }
}
