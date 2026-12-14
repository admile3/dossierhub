import "server-only";
import {
  itemReferenceSchema,
  referenceHref,
  type ItemReference,
  type LibraryReferenceTarget,
  type ReferenceResolution,
} from "@/schemas/reference";
import { readAcademicRecord, RecordAccessError } from "./academic-records";
import { readAttachmentReference } from "./attachments";

function unavailable(ref: ItemReference): ReferenceResolution {
  return {
    availability: "unavailable",
    ref,
    type: ref.type,
    status: "unavailable",
    title:
      ref.type === "academicRecord"
        ? "Unavailable academic record"
        : "Unavailable supporting document",
    href: null,
  };
}
/** Both branches re-use server-authorized owner-scoped repositories. */
export async function resolveLibraryReference(
  input: unknown,
): Promise<LibraryReferenceTarget> {
  const ref = itemReferenceSchema.parse(input);
  try {
    if (ref.type === "academicRecord") {
      const record = await readAcademicRecord(ref.id);
      return {
        record,
        attachment: null,
        resolution: {
          availability: "available",
          ref,
          type: ref.type,
          title: record.title,
          status: record.status,
          category: record.category,
          href: referenceHref(ref),
        },
      };
    }
    const { record, attachment } = await readAttachmentReference(
      ref.recordId,
      ref.id,
    );
    return {
      record,
      attachment,
      resolution: attachment
        ? {
            availability: "available",
            ref,
            type: ref.type,
            title: attachment.displayName,
            status: record.status,
            href: referenceHref(ref),
          }
        : unavailable(ref),
    };
  } catch (error) {
    if (error instanceof RecordAccessError && error.status === 404)
      return { record: null, attachment: null, resolution: unavailable(ref) };
    throw error; // Auth, inactive accounts, unsupported versions and outages stay errors.
  }
}
/** Minimal public summary; excludes owner, filenames, private paths and journals. */
export async function resolveItemReference(
  input: unknown,
): Promise<ReferenceResolution> {
  return (await resolveLibraryReference(input)).resolution;
}
