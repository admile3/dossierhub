"use client";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_ATTACHMENT_BYTES,
  attachmentTypes,
  extension,
  type Attachment,
} from "@/schemas/attachment";

export function Attachments({
  recordId,
  targetId,
}: {
  recordId: string;
  targetId?: string;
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
  const input = useRef<HTMLInputElement>(null);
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
    const files = Array.from(input.current?.files ?? []);
    if (!files.length) {
      setError("Choose at least one file.");
      return;
    }
    await run(async () => {
      for (const file of files) {
        if (
          !extension(file.name) ||
          file.size === 0 ||
          file.size > MAX_ATTACHMENT_BYTES
        )
          throw new Error(
            "Choose PDF, DOCX, PPTX, PNG, or JPEG files, up to 25 MB each.",
          );
        setNotice(`Preparing ${file.name}…`);
        const reservation = await json(base, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name, size: file.size }),
        });
        const data = new FormData();
        for (const [key, value] of Object.entries(reservation.upload.fields))
          data.append(key, String(value));
        data.append("file", file);
        setNotice(`Uploading ${file.name}…`);
        const transfer = await fetch(reservation.upload.url, {
          method: "POST",
          body: data,
          credentials: "omit",
        });
        if (!transfer.ok)
          throw new Error(
            "File transfer failed. The incomplete upload is tracked below; retry verification or delete it.",
          );
        setNotice(`Verifying ${file.name}…`);
        await json(`${base}/${reservation.id}/complete`, { method: "POST" });
      }
      if (input.current) input.current.value = "";
      setNotice("Attachments uploaded and verified.");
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
      className="ui-section-divider border-t"
      style={{ borderColor: "var(--border)" }}
      aria-labelledby="attachments-heading"
    >
      <h3 id="attachments-heading" className="text-lg font-semibold">
        Supporting documents and evidence
      </h3>
      <p className="muted-text ui-message text-sm">
        Private files for this record. PDF, DOCX, PPTX, PNG, and JPEG; maximum
        25 MB per file. Archiving a record preserves its attachments.
      </p>
      <form onSubmit={upload}>
        <fieldset
          disabled={busy || loading}
          className="grid min-w-0 grid-cols-1 ui-inline"
        >
          <div className="form-field">
            <label htmlFor="attachment-files">
              Choose supporting documents
            </label>
            <input
              ref={input}
              id="attachment-files"
              type="file"
              multiple
              accept={Object.entries(attachmentTypes)
                .map(([ext]) => `.${ext}`)
                .join(",")}
            />
          </div>
          <div>
            <button className="button" type="submit">
              Upload files
            </button>
          </div>
        </fieldset>
      </form>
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
      {!loading && !busy && !error && displayed.length === 0 && (
        <p className="muted-text">
          {cursor
            ? "No visible attachments in this batch. Load more to continue."
            : "No attachments in this loaded set. Upload supporting evidence to get started."}
        </p>
      )}
      <ul className="grid min-w-0 grid-cols-1 ui-inline" aria-busy={busy}>
        {displayed.map((item) => (
          <li
            className={`surface-card min-w-0${item.id === target?.id ? " reference-target" : ""}`}
            key={item.id}
          >
            <h4
              ref={item.id === target?.id ? targetHeading : undefined}
              tabIndex={item.id === target?.id ? -1 : undefined}
              className="font-semibold break-words"
            >
              {item.displayName}
            </h4>
            {item.id === target?.id && (
              <p className="muted-text text-sm">Linked supporting document</p>
            )}
            <p className="muted-text mt-1 text-sm break-words">
              {item.filename} · {(item.size / 1024 / 1024).toFixed(2)} MB ·{" "}
              {item.state}
            </p>
            {item.error && (
              <p className="auth-error mt-2 text-sm">{item.error}</p>
            )}
            {rename?.id === item.id ? (
              <form
                className="ui-space-top-sm grid ui-inline"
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
              <div className="ui-space-top-sm flex flex-wrap ui-tight">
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
                        View<span className="sr-only"> {item.displayName}</span>
                      </a>
                    )}
                    <a
                      className="button button-secondary"
                      href={`${base}/${item.id}/content?mode=download`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Download
                      <span className="sr-only"> {item.displayName}</span>
                    </a>
                    <CopyReferenceLink
                      reference={{
                        type: "supportingDocument",
                        recordId,
                        id: item.id,
                      }}
                      title={item.displayName}
                    />
                    <button
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() =>
                        setRename({ id: item.id, name: item.displayName })
                      }
                    >
                      Rename<span className="sr-only"> {item.displayName}</span>
                    </button>
                  </>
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
