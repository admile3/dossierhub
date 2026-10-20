"use client";
import { useId, useRef, useState } from "react";
import { Link as LinkIcon } from "lucide-react";
import { referenceHref, type ItemReference } from "@/schemas/reference";

export function CopyReferenceLink({
  reference,
  title,
}: {
  reference: ItemReference;
  title: string;
}) {
  const [notice, setNotice] = useState("");
  const [fallback, setFallback] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="reference-copy">
      <button
        type="button"
        className="button button-secondary reference-inline"
        aria-label={`Copy link to ${title}`}
        onClick={async () => {
          const url = new URL(referenceHref(reference), window.location.origin)
            .href;
          try {
            await navigator.clipboard.writeText(url);
            setFallback("");
            setNotice("Item link copied. Sign-in is required to open it.");
          } catch {
            setFallback(url);
            setNotice("Select and copy the item link below.");
          }
        }}
      >
        {" "}
        <LinkIcon size={16} aria-hidden="true" />
        Copy link
      </button>
      <span role="status" className="text-sm">
        {notice}
      </span>
      {fallback && (
        <div className="form-field">
          <label htmlFor={id}>Item link</label>
          <input
            id={id}
            ref={input}
            readOnly
            value={fallback}
            onFocus={(event) => event.target.select()}
          />
        </div>
      )}
    </div>
  );
}
