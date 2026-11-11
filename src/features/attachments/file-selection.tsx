"use client";
import { UploadCloud } from "lucide-react";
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
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  function addFiles(added: File[]) {
    if (disabled) return;
    const error = fileSelectionError(added);
    setError(error);
    if (!error) {
      const next = [...files];
      for (const file of added) {
        if (
          !next.some(
            (existing) =>
              existing.name === file.name &&
              existing.size === file.size &&
              existing.lastModified === file.lastModified,
          )
        )
          next.push(file);
      }
      onChange(next);
    }
  }
  return (
    <div className="file-selection">
      <div
        className={`file-dropzone${dragging && !disabled ? " is-dragging" : ""}`}
        role="group"
        aria-label="Supporting document file selection"
        aria-disabled={disabled}
        aria-describedby={`${id}-guidance`}
        onDragEnter={(event) => {
          event.preventDefault();
          if (
            !disabled &&
            Array.from(event.dataTransfer.types).includes("Files")
          ) {
            dragDepth.current++;
            setDragging(true);
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <UploadCloud
          className="file-dropzone-icon"
          size={28}
          aria-hidden="true"
        />
        <div className="file-dropzone-copy">
          <p className="font-semibold">Drag &amp; drop files here.</p>
          <p className="muted-text text-sm">or choose files from your device</p>
        </div>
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
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <span
          id={`${id}-guidance`}
          className="file-type-guidance muted-text text-sm"
        >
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
