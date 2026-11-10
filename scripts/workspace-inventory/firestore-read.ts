import type { Target } from "./target";
import { assertNonproductionProject, verifyProject } from "./target";
export type Document = { id: string; data: Record<string, unknown> };
export type ReadPort = {
  list(
    collection: string,
    fields: readonly string[],
    token?: string,
  ): Promise<{ documents: Document[]; next?: string }>;
  get(path: string, fields: readonly string[]): Promise<Document | null>;
};
export type GetJSON = (url: string) => Promise<unknown>;
export class ReadFailure extends Error {
  constructor(public code: string) {
    super(code);
  }
}
function map(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function decode(value: unknown): unknown {
  if (!map(value)) throw new ReadFailure("invalid_response");
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if (map(value.arrayValue))
    return Array.isArray(value.arrayValue.values)
      ? value.arrayValue.values.map(decode)
      : [];
  if (map(value.mapValue)) return fields(value.mapValue.fields ?? {});
  // References/bytes/geopoints are not exported; they cannot become resource paths.
  return null;
}
function fields(input: unknown): Record<string, unknown> {
  if (!map(input)) throw new ReadFailure("invalid_response");
  return Object.fromEntries(
    Object.entries(input).map(([k, v]) => [k, decode(v)]),
  );
}
/** Fixed Google host, GET only, no redirect or arbitrary resource path. */
export async function verifiedFirestoreReader(
  target: Target,
  getJSON: GetJSON,
): Promise<ReadPort> {
  assertNonproductionProject(target.projectId);
  verifyProject(
    target,
    await getJSON(
      `https://cloudresourcemanager.googleapis.com/v3/projects/${target.projectNumber}`,
    ),
  );
  const root = `projects/${target.projectId}/databases/${target.databaseId}/documents/`;
  function pathAllowed(path: string, document: boolean) {
    const p = path.split("/");
    if (p[0] !== "users" || !target.accountUids.includes(p[1]))
      throw new ReadFailure("path_refused");
    const valid = document
      ? p.length === 4 &&
        p[2] === "preferences" &&
        ["academicTrack", "academicWorkspace"].includes(p[3])
      : (p.length === 3 &&
          ["academicWorkspaces", "academicRecords", "calendarEvents"].includes(
            p[2],
          )) ||
        (p.length === 5 &&
          p[2] === "academicWorkspaces" &&
          /^[A-Za-z0-9]{20}$/.test(p[3]) &&
          ["academicTracks", "requirements"].includes(p[4]));
    if (!valid) throw new ReadFailure("path_refused");
  }
  function url(path: string, projection: readonly string[]) {
    const u = new URL(
      `https://firestore.googleapis.com/v1/${root.split("/").map(encodeURIComponent).join("/")}${path.split("/").map(encodeURIComponent).join("/")}`,
    );
    for (const field of projection)
      u.searchParams.append("mask.fieldPaths", field);
    if (target.readTime) u.searchParams.set("readTime", target.readTime);
    return u;
  }
  function document(raw: unknown, expectedParent: string): Document {
    if (
      !map(raw) ||
      typeof raw.name !== "string" ||
      !raw.name.startsWith(root + expectedParent + "/")
    )
      throw new ReadFailure("invalid_response");
    const id = raw.name.slice((root + expectedParent + "/").length);
    if (!id || id.includes("/")) throw new ReadFailure("invalid_response");
    return { id, data: fields(raw.fields ?? {}) };
  }
  return {
    async list(path, projection, token) {
      pathAllowed(path, false);
      const u = url(path, projection);
      u.searchParams.set("pageSize", "25");
      u.searchParams.set("orderBy", "__name__");
      if (token) u.searchParams.set("pageToken", token);
      const raw = await getJSON(u.href);
      if (
        !map(raw) ||
        (raw.documents !== undefined && !Array.isArray(raw.documents)) ||
        (raw.nextPageToken !== undefined &&
          typeof raw.nextPageToken !== "string")
      )
        throw new ReadFailure("invalid_response");
      return {
        documents: ((raw.documents ?? []) as unknown[]).map((d) =>
          document(d, path),
        ),
        ...(raw.nextPageToken ? { next: String(raw.nextPageToken) } : {}),
      };
    },
    async get(path, projection) {
      pathAllowed(path, true);
      try {
        const raw = await getJSON(url(path, projection).href);
        return document(raw, path.split("/").slice(0, -1).join("/"));
      } catch (error) {
        if (error instanceof ReadFailure && error.code === "not_found")
          return null;
        throw error;
      }
    },
  };
}
/** Authentication may refresh credentials, but all resource requests are GET. */
export function authenticatedGet(
  token: () => Promise<string>,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): GetJSON {
  return async (url) => {
    const u = new URL(url);
    if (
      u.protocol !== "https:" ||
      ![
        "firestore.googleapis.com",
        "cloudresourcemanager.googleapis.com",
      ].includes(u.hostname) ||
      u.port ||
      u.username ||
      u.password
    )
      throw new ReadFailure("host_refused");
    const response = await request(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${await token()}` },
      redirect: "error",
      signal,
    });
    if (!response.ok)
      throw new ReadFailure(
        response.status === 404
          ? "not_found"
          : response.status === 403
            ? "permission_denied"
            : "read_failed",
      );
    const reader = response.body?.getReader();
    if (!reader) throw new ReadFailure("invalid_response");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 16 * 1024 * 1024) {
        await reader.cancel();
        throw new ReadFailure("response_too_large");
      }
      chunks.push(part.value);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
    } catch {
      throw new ReadFailure("invalid_response");
    }
  };
}
