"use client";
import {
  FileText,
  Image as ImageIcon,
  Paperclip,
  Eye,
  Download,
} from "lucide-react";
import { AttachmentMore } from "./attachment-more";
import { LocalTimestamp } from "@/features/library/record-detail";
import { FileSelection, fileSize } from "./file-selection";
import { uploadEvidence } from "./upload-files";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { type Attachment } from "@/schemas/attachment";
import { PanelEmptyState } from "@/components/shared/panel-section";

/** Soft breaks preserve exact names while preferring filename separators over letters. */
function DocumentName({ value }: { value: string }) {
  return (
    <>
      {value.split(/([_.\-\s]+)/).map((part, index) => (
        <Fragment key={index}>
          {part}
          {/[_.\-\s]$/.test(part) && <wbr />}
        </Fragment>
      ))}
    </>
  );
}
export function Attachments({
  recordId,
  targetId,
  onStateChange,
  hideUpload = false,
  headingId,
}: {
  recordId: string;
  targetId?: string;
  hideUpload?: boolean;
  /** A coordinated editor may supply the one visible section heading. */
  headingId?: string;
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
}) {
  const [items, setItems] = useState<Attachment[]>([]);
  const [target, setTarget] = useState<Attachment | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const targetHeading = useRef<HTMLHeadingElement>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rename, setRename] = useState<{ id: string; name: string } | null>(
    null,
  );
  const renameInput = useRef<HTMLInputElement>(null);
  const renameId = rename?.id;
  useEffect(() => {
    if (renameId) renameInput.current?.focus();
  }, [renameId]);
  const [files, setFiles] = useState<File[]>([]);
  useEffect(() => {
    onStateChange?.({ dirty: files.length > 0 || rename !== null, busy });
    return () => onStateChange?.({ dirty: false, busy: false });
  }, [files.length, rename, busy, onStateChange]);
  const base = `/api/academic-records/${recordId}/attachments`;
  async function json(url: string, options?: RequestInit) {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...options,
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.error ?? "The attachment operation failed.");
    return body;
  }
  const load = useCallback(
    async (continuation?: string, signal?: AbortSignal) =>
      fetch(
        `/api/academic-records/${recordId}/attachments${continuation ? `?cursor=${continuation}` : ""}`,
        { credentials: "same-origin", cache: "no-store", signal },
      ).then(async (response) => {
        const body = await response.json();
        if (signal?.aborted) return;
        if (!response.ok || !Array.isArray(body.attachments))
          throw new Error(body.error ?? "Unable to load attachments.");
        setItems((previous) =>
          continuation ? [...previous, ...body.attachments] : body.attachments,
        );
        setCursor(body.nextCursor);
        if (targetId && !continuation) {
          const focused = await fetch(
            `/api/academic-records/${recordId}/attachments/${targetId}`,
            { credentials: "same-origin", cache: "no-store", signal },
          );
          if (signal?.aborted) return;
          if (focused.status === 404) {
            setTarget(null);
            setTargetMissing(true);
          } else {
            const item = await focused.json();
            if (signal?.aborted) return;
            if (!focused.ok) {
              setTarget(null);
              throw new Error(
                item.error ?? "Unable to load the linked supporting document.",
              );
            }
            if (
              item.id !== targetId ||
              item.recordId !== recordId ||
              item.state !== "ready"
            ) {
              setTarget(null);
              throw new Error(
                "The linked supporting document could not be verified. Retry loading.",
              );
            }
            setTarget(item);
            setTargetMissing(false);
          }
        }
      }),
    [recordId, targetId],
  );
  useEffect(() => {
    const controller = new AbortController();
    void load(undefined, controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load attachments.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load]);
  useEffect(() => {
    if (!loading && target) {
      targetHeading.current?.focus();
      targetHeading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [loading, target]);
  // Pin the authorized target independently of list pagination, without duplicates.
  const displayed = target
    ? [target, ...items.filter((item) => item.id !== target.id)]
    : items.filter((item) => item.id !== targetId);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setNotice("");
      setError(
        error instanceof Error ? error.message : "Attachment operation failed.",
      );
    } finally {
      await load().catch(() =>
        setError(
          (previous) =>
            previous || "Unable to refresh attachments. Retry loading.",
        ),
      );
      setBusy(false);
    }
  }
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length) {
      setError("Choose at least one file.");
      return;
    }
    await run(async () => {
      const result = await uploadEvidence(recordId, files, setNotice);
      setFiles([]);
      if (result.failures.length) {
        setError(
          `${result.uploaded.length} uploaded and verified; ${result.failures.length} failed. ${result.failures.map((failure) => failure.message).join(" ")}`,
        );
        setNotice(
          "Upload finished with errors. Successful files have been preserved.",
        );
      } else setNotice("Attachments uploaded and verified.");
    });
  }
  async function remove(item: Attachment) {
    if (
      !window.confirm(
        `Delete “${item.displayName}”? This cannot be undone in DossierHub.`,
      )
    )
      return;
    await run(async () => {
      await json(`${base}/${item.id}`, { method: "DELETE" });
      setNotice("Attachment deleted.");
    });
  }
  return (
    <section
      className={`record-evidence${headingId ? "" : " ui-section-divider border-t"}`}
      style={{ borderColor: "var(--border)" }}
      aria-labelledby={headingId ?? "attachments-heading"}
    >
      {!headingId && (
        <div className="record-evidence-heading">
          <h3 id="attachments-heading" className="text-lg font-semibold">
            <Paperclip size={24} aria-hidden="true" /> Supporting documents and
            evidence
          </h3>
          <p className="muted-text text-sm">
            PDF, DOCX, PPTX, PNG, and JPEG; maximum 25 MB per file.
          </p>
        </div>
      )}
      <p className="sr-only">
        Private files for this record. Archiving a record preserves its
        attachments.
      </p>
      {!hideUpload && (
        <form onSubmit={upload}>
          <fieldset
            disabled={busy || loading}
            className="grid min-w-0 grid-cols-1 ui-inline"
          >
            <FileSelection
              files={files}
              onChange={setFiles}
              disabled={busy || loading}
            />
            <div className="evidence-upload-submit">
              <button className="button" type="submit">
                Upload files
              </button>
            </div>
          </fieldset>
        </form>
      )}
      <p role="status" aria-live="polite" className="ui-message text-sm">
        {loading ? "Loading attachments…" : notice}
      </p>
      {error && (
        <div role="alert" className="auth-error ui-message">
          <p>{error}</p>
          <button
            type="button"
            className="button button-secondary mt-2"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setLoading(false);
              })
            }
          >
            Retry loading attachments
          </button>
        </div>
      )}
      {targetMissing && (
        <p role="status" className="muted-text ui-message">
          The linked supporting document is unavailable. No file has been
          opened.
        </p>
      )}
      {!loading &&
        !busy &&
        !error &&
        displayed.length === 0 &&
        (headingId ? (
          <PanelEmptyState
            title={
              cursor
                ? "No visible attachments in this batch"
                : "No attachments in this loaded set"
            }
            description={
              cursor
                ? "Load more attachments to continue."
                : "Choose files above, then Save record to upload supporting evidence."
            }
          />
        ) : (
          <p className="muted-text">
            {cursor
              ? "No visible attachments in this batch. Load more to continue."
              : "No attachments in this loaded set. Upload supporting evidence to get started."}
          </p>
        ))}
      <ul className="grid min-w-0 grid-cols-1 ui-inline" aria-busy={busy}>
        {displayed.map((item) => (
          <li
            className={`surface-card document-row min-w-0${item.id === target?.id ? " reference-target" : ""}`}
            key={item.id}
          >
            <div className="document-row-content">
              <div className="document-row-heading">
                <span
                  className={`document-icon${item.mime === "application/pdf" ? " document-icon-pdf" : ""}`}
                  aria-hidden="true"
                >
                  {item.mime.startsWith("image/") ? (
                    <ImageIcon size={22} />
                  ) : (
                    <>
                      <FileText size={28} />
                      {item.mime === "application/pdf" && (
                        <span className="document-format-label">PDF</span>
                      )}
                    </>
                  )}
                </span>
                <h4
                  ref={item.id === target?.id ? targetHeading : undefined}
                  tabIndex={item.id === target?.id ? -1 : undefined}
                  className="font-semibold break-words"
                  aria-label={item.displayName}
                >
                  <DocumentName value={item.displayName} />
                </h4>
                <span
                  className={`record-badge document-state document-state-${item.state}`}
                >
                  {item.state}
                </span>
              </div>
              {item.id === target?.id && (
                <p className="muted-text text-sm">Linked supporting document</p>
              )}
              {item.filename !== item.displayName && (
                <p className="muted-text mt-1 text-sm break-words">
                  <span className="font-medium">Original file: </span>
                  <DocumentName value={item.filename} />
                </p>
              )}
              <p className="muted-text mt-1 text-sm break-words">
                {item.filename.split(".").at(-1)?.toUpperCase()} ·{" "}
                {fileSize(item.size)} · Uploaded{" "}
                <LocalTimestamp value={item.createdAt} compact />
              </p>
              {item.error && (
                <p className="auth-error mt-2 text-sm">{item.error}</p>
              )}
            </div>
            {rename?.id === item.id ? (
              <form
                className="document-rename grid ui-inline"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await json(`${base}/${item.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ displayName: rename.name }),
                    });
                    setRename(null);
                    setNotice("Attachment renamed.");
                  });
                }}
              >
                <div className="form-field">
                  <label htmlFor={`attachment-name-${item.id}`}>
                    Attachment name
                  </label>
                  <input
                    ref={renameInput}
                    id={`attachment-name-${item.id}`}
                    required
                    maxLength={150}
                    value={rename.name}
                    disabled={busy}
                    onChange={(event) =>
                      setRename({ ...rename, name: event.target.value })
                    }
                  />
                </div>
                <div className="flex flex-wrap ui-tight">
                  <button className="button" disabled={busy}>
                    Save name
                  </button>
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => setRename(null)}
                  >
                    Cancel rename
                  </button>
                </div>
              </form>
            ) : (
              <div className="document-actions flex flex-wrap ui-tight">
                {item.state === "ready" && (
                  <>
                    {["application/pdf", "image/png", "image/jpeg"].includes(
                      item.mime,
                    ) && (
                      <a
                        className="button button-secondary"
                        href={`${base}/${item.id}/content?mode=view`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Eye size={18} aria-hidden="true" /> View
                        <span className="sr-only"> {item.displayName}</span>
                      </a>
                    )}
                    <a
                      className="button button-secondary"
                      href={`${base}/${item.id}/content?mode=download`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download size={18} aria-hidden="true" /> Download
                      <span className="sr-only"> {item.displayName}</span>
                    </a>
                    <CopyReferenceLink
                      iconOnly={!!headingId}
                      reference={{
                        type: "supportingDocument",
                        recordId,
                        id: item.id,
                      }}
                      title={item.displayName}
                    />
                  </>
                )}
                <AttachmentMore title={item.displayName}>
                  {item.state === "ready" && (
                    <button
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() =>
                        setRename({ id: item.id, name: item.displayName })
                      }
                    >
                      Rename<span className="sr-only"> {item.displayName}</span>
                    </button>
                  )}
                  {["pending", "finalizing"].includes(item.state) && (
                    <button
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await json(`${base}/${item.id}/complete`, {
                            method: "POST",
                          });
                          setNotice("Attachment verified.");
                        })
                      }
                    >
                      Retry verification
                      <span className="sr-only"> {item.displayName}</span>
                    </button>
                  )}
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() => void remove(item)}
                  >
                    {item.state === "deleting" ? "Retry deletion" : "Delete"}
                    <span className="sr-only"> {item.displayName}</span>
                  </button>
                </AttachmentMore>
              </div>
            )}
          </li>
        ))}
      </ul>
      {cursor && (
        <button
          className="button button-secondary ui-space-top-sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void load(cursor)
              .catch(() => setError("Unable to load more attachments."))
              .finally(() => setBusy(false));
          }}
        >
          Load more attachments
        </button>
      )}
    </section>
  );
}
