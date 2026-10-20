import Link from "next/link";
import { BookOpen, Paperclip } from "lucide-react";
import { referenceHref, type ReferenceResolution } from "@/schemas/reference";

export function ReferenceLink({
  resolution,
}: {
  resolution: ReferenceResolution;
}) {
  const Icon = resolution.type === "academicRecord" ? BookOpen : Paperclip;
  if (resolution.availability === "unavailable")
    return (
      <span className="reference-inline muted-text">
        <Icon size={16} aria-hidden="true" />
        {resolution.title}
      </span>
    );
  return (
    <Link
      href={referenceHref(resolution.ref)}
      prefetch={false}
      className="reference-inline text-link"
    >
      <Icon size={16} aria-hidden="true" />
      <span>{resolution.title}</span>
      <span className="sr-only">
        {" "}
        —{" "}
        {resolution.type === "academicRecord"
          ? "Academic record"
          : "Supporting document"}
      </span>
      {resolution.status === "archived" && (
        <span className="muted-text text-sm">(archived record)</span>
      )}
    </Link>
  );
}
