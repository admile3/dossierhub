"use client";
import { useId, useRef, useState } from "react";
import { attachmentTypes } from "@/schemas/attachment";
import { fileSelectionError } from "./upload-files";
export function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
export function FileSelection({
  files,
  onChange,
  disabled = false,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  return (
    <div className="file-selection">
      <div className="flex flex-wrap items-center ui-inline">
        <button
          className="button button-secondary"
          type="button"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          Browse Files
        </button>
        <label className="sr-only" htmlFor={id}>
          Choose supporting documents
        </label>
        <input
          ref={input}
          id={id}
          className="sr-only"
          tabIndex={-1}
          type="file"
          multiple
          disabled={disabled}
          accept={Object.keys(attachmentTypes)
            .map((ext) => `.${ext}`)
            .join(",")}
          onChange={(event) => {
            const added = Array.from(event.target.files ?? []);
            const error = fileSelectionError(added);
            setError(error);
            if (!error)
              onChange([
                ...files,
                ...added.filter(
                  (file) =>
                    !files.some(
                      (existing) =>
                        existing.name === file.name &&
                        existing.size === file.size &&
                        existing.lastModified === file.lastModified,
                    ),
                ),
              ]);
            event.target.value = "";
          }}
        />
        <span className="muted-text text-sm">
          PDF, DOCX, PPTX, PNG or JPEG · Up to 25 MB each
        </span>
      </div>
      {files.length > 0 && (
        <ul
          className="selected-files ui-space-top-sm"
          aria-label="Selected files"
        >
          {files.map((file, index) => (
            <li key={`${index}-${file.name}`}>
              <span className="min-w-0 break-words">
                {file.name}{" "}
                <span className="muted-text">· {fileSize(file.size)}</span>
              </span>
              <button
                type="button"
                className="text-link"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                Remove<span className="sr-only"> {file.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="auth-error ui-space-top-sm">
          {error}
        </p>
      )}
    </div>
  );
}
