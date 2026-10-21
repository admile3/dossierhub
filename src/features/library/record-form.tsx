"use client";
import { TagPicker } from "@/features/tags/tag-picker";
import type { TagLabel } from "@/schemas/tag";
import { useToast } from "@/components/shared/toast-provider";
import { FileSelection } from "@/features/attachments/file-selection";
import { uploadEvidence } from "@/features/attachments/upload-files";
import { useEffect, useState } from "react";
import {
  academicRecordInputSchema,
  recordCategories,
  type AcademicRecord,
  type AcademicRecordInput,
} from "@/schemas/record";

type Props = {
  record?: AcademicRecord;
  onSaved: (id: string) => Promise<void>;
  onCancel: () => void;
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
};
export function RecordForm({
  record,
  onSaved,
  onCancel,
  onStateChange,
}: Props) {
  const toast = useToast();
  const [selectedTags, setSelectedTags] = useState<TagLabel[]>(
    record?.resolvedTags ??
      record?.tags.map((id) => ({
        id,
        name: "Unavailable tag",
        status: "unavailable" as const,
      })) ??
      [],
  );
  const [tagBusy, setTagBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {},
  );
  useEffect(() => {
    onStateChange?.({
      dirty: !savedId && (dirty || files.length > 0),
      busy: busy || tagBusy,
    });
    return () => onStateChange?.({ dirty: false, busy: false });
  }, [dirty, busy, files.length, savedId, tagBusy, onStateChange]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || tagBusy || savedId) return;
    setError("");
    setFields({});
    const values = new FormData(event.currentTarget);
    const input = Object.fromEntries(values);
    const split = (name: string) =>
      String(values.get(name) ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    const parsed = academicRecordInputSchema.safeParse({
      ...input,
      tags: selectedTags.map((tag) => tag.id),
      collaborators: split("collaborators"),
    });
    if (!parsed.success) {
      setFields(parsed.error.flatten().fieldErrors);
      setError("Check the highlighted fields.");
      return;
    }
    setBusy(true);
    let persistedId: string | null = null;
    try {
      const response = await fetch(
        record ? `/api/academic-records/${record.id}` : "/api/academic-records",
        {
          method: record ? "PUT" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        toast.error("Unable to save record");
        setError(result.error ?? "Unable to save the record.");
        setFields(result.fields ?? {});
        return;
      }
      // The record is durable before files are reserved; never resubmit its POST.
      persistedId = result.id;
      setSavedId(result.id);
      toast.success(record ? "Record saved" : "Record created");
      if (!record && files.length) {
        const outcome = await uploadEvidence(result.id, files, setProgress);
        setFiles([]);
        if (outcome.failures.length) {
          toast.error(
            "Some supporting documents could not upload",
            "Your record is saved. Review the recovery instructions below.",
          );
          setProgress("");
          setError(
            `Record saved. ${outcome.uploaded.length} files uploaded and verified; ${outcome.failures.length} failed. ${outcome.failures.map((failure) => failure.message).join(" ")}`,
          );
          return;
        }
      }
      await onSaved(result.id);
    } catch {
      toast.error(
        persistedId
          ? "Record saved, but the operation could not finish"
          : "Unable to save record",
      );
      setError(
        persistedId
          ? "Your record was saved, but the operation could not finish. Open the saved record below to review its attachments."
          : "Unable to save the record. Check your connection and your library before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function field(
    name: keyof AcademicRecordInput,
    label: string,
    type = "text",
    required = false,
    maxLength?: number,
  ) {
    const value = record?.[name];
    return (
      <div className="form-field">
        <label htmlFor={`record-${name}`}>
          {label}
          {required ? " (required)" : ""}
        </label>
        <input
          id={`record-${name}`}
          name={name}
          type={type}
          required={required}
          maxLength={maxLength}
          defaultValue={Array.isArray(value) ? value.join(", ") : (value ?? "")}
          aria-invalid={!!fields[name]}
          aria-describedby={fields[name] ? `error-${name}` : undefined}
        />
        {fields[name] && (
          <p id={`error-${name}`} className="auth-error text-sm">
            {fields[name]?.join(" ")}
          </p>
        )}
      </div>
    );
  }
  return (
    <section className="surface-card" aria-labelledby="record-form-heading">
      <h2
        id="record-form-heading"
        tabIndex={-1}
        className="ui-heading-gap text-xl font-semibold"
      >
        {record ? "Edit record" : "Add academic record"}
      </h2>
      <form
        onSubmit={submit}
        onChangeCapture={() => setDirty(true)}
        aria-busy={busy || tagBusy}
      >
        <fieldset
          disabled={busy || tagBusy || !!savedId}
          className="grid min-w-0 grid-cols-1 ui-grid"
        >
          <div className="form-field">
            <label htmlFor="record-category">Category (required)</label>
            <select
              id="record-category"
              name="category"
              defaultValue={record?.category ?? "publication"}
              required
              aria-invalid={!!fields.category}
              aria-describedby={fields.category ? "error-category" : undefined}
            >
              {Object.entries(recordCategories).map(([id, label]) => (
                <option value={id} key={id}>
                  {label}
                </option>
              ))}
            </select>
            {fields.category && (
              <p className="auth-error text-sm" id="error-category">
                {fields.category.join(" ")}
              </p>
            )}
          </div>
          {field("title", "Title", "text", true, 300)}
          <div className="form-field">
            <label htmlFor="record-description">Description</label>
            <textarea
              id="record-description"
              name="description"
              rows={4}
              maxLength={10000}
              defaultValue={record?.description ?? ""}
              aria-invalid={!!fields.description}
              aria-describedby={
                fields.description ? "error-description" : undefined
              }
            />
            {fields.description && (
              <p id="error-description" className="auth-error text-sm">
                {fields.description.join(" ")}
              </p>
            )}
          </div>
          <div className="grid ui-grid sm:grid-cols-3">
            {field("accomplishmentDate", "Accomplishment date", "date", true)}
            {field("startDate", "Start date", "date")}
            {field("endDate", "End date", "date")}
          </div>
          {field(
            "organization",
            "Organization, institution, publisher, or venue",
            "text",
            false,
            300,
          )}
          {field(
            "collaborators",
            "Collaborators or contributors (comma-separated)",
          )}
          {field("externalUrl", "External reference URL", "url", false, 2048)}
          <TagPicker
            disabled={busy || !!savedId}
            value={selectedTags}
            onChange={(tags) => {
              setSelectedTags(tags);
              setDirty(true);
            }}
            onBusyChange={setTagBusy}
          />
          {fields.tags && (
            <p role="alert" className="auth-error">
              {fields.tags.join(" ")}
            </p>
          )}
          {!!record?.legacyTags?.length && (
            <p className="muted-text text-sm">
              Legacy labels retained for reference:{" "}
              {record.legacyTags.join(", ")}. Select or create registry tags to
              assign them; labels are not converted automatically.
            </p>
          )}
          <p className="muted-text text-sm">
            Up to 50 contributors (200 characters each) and 30 reusable tags.
            Dates are calendar dates with no time zone.
          </p>
          {!record && (
            <section
              className="record-section"
              aria-labelledby="creation-evidence-heading"
            >
              <h3 id="creation-evidence-heading">
                Supporting documents (optional)
              </h3>
              <p className="muted-text ui-message text-sm">
                Choose evidence now or add it later. Files upload after the
                record is saved. A file failure does not undo the saved record
                or successful uploads.
              </p>
              <FileSelection
                files={files}
                onChange={setFiles}
                disabled={busy || tagBusy || !!savedId}
              />
            </section>
          )}
          <div className="flex flex-wrap ui-inline">
            <button className="button" type="submit">
              {busy ? "Saving…" : "Save record"}
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </fieldset>
        {savedId && !busy && (
          <button
            className="button ui-space-top-sm"
            type="button"
            onClick={() => {
              setBusy(true);
              void onSaved(savedId)
                .catch(() =>
                  setError(
                    "Unable to open the saved record. Reload your library to review it.",
                  ),
                )
                .finally(() => setBusy(false));
            }}
          >
            Open saved record
          </button>
        )}
        {error && (
          <p role="alert" className="auth-error ui-space-top-sm">
            {error}
          </p>
        )}
        <p className="text-sm" role="status" aria-live="polite">
          {busy ? progress || "Saving your record…" : ""}
        </p>
      </form>
    </section>
  );
}
