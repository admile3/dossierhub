"use client";
import { useToast } from "@/components/shared/toast-provider";
import { useId, useRef, useState } from "react";
import { Link as LinkIcon } from "lucide-react";
import { referenceHref, type ItemReference } from "@/schemas/reference";

export function CopyReferenceLink({
  reference,
  title,
  iconOnly = false,
  disabled = false,
}: {
  reference: ItemReference;
  title: string;
  iconOnly?: boolean;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [notice, setNotice] = useState("");
  const [fallback, setFallback] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="reference-copy">
      <button
        type="button"
        className={`button button-secondary reference-inline${iconOnly ? " directory-icon-button" : ""}`}
        disabled={disabled}
        title={`Copy link to ${title}`}
        aria-label={`Copy link to ${title}`}
        onClick={async () => {
          const url = new URL(referenceHref(reference), window.location.origin)
            .href;
          try {
            await navigator.clipboard.writeText(url);
            setFallback("");
            setNotice("");
            toast.success("Link copied");
          } catch {
            toast.error(
              "Unable to copy link",
              "Select and copy the link below.",
            );
            setFallback(url);
            setNotice("Select and copy the item link below.");
          }
        }}
      >
        {" "}
        <LinkIcon size={16} aria-hidden="true" />
        <span className={iconOnly ? "sr-only" : undefined}>Copy link</span>
      </button>
      <span role="status" className={iconOnly ? "sr-only" : "text-sm"}>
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
