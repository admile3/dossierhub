"use client";
import { useState } from "react";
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
};
export function RecordForm({ record, onSaved, onCancel }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {},
  );
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      tags: split("tags"),
      collaborators: split("collaborators"),
    });
    if (!parsed.success) {
      setFields(parsed.error.flatten().fieldErrors);
      setError("Check the highlighted fields.");
      return;
    }
    setBusy(true);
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
        setError(result.error ?? "Unable to save the record.");
        setFields(result.fields ?? {});
        return;
      }
      await onSaved(result.id);
    } catch {
      setError(
        "Unable to save the record. Check your connection and try again.",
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
        className="ui-heading-gap text-xl font-semibold"
      >
        {record ? "Edit record" : "Add academic record"}
      </h2>
      <form onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={busy} className="grid min-w-0 grid-cols-1 ui-grid">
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
          {field("tags", "Tags (comma-separated)")}
          <p className="muted-text text-sm">
            Up to 50 contributors (200 characters each) and 30 tags (64
            characters each). Dates are calendar dates with no time zone.
          </p>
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
        {error && (
          <p role="alert" className="auth-error ui-space-top-sm">
            {error}
          </p>
        )}
        <p className="text-sm" role="status" aria-live="polite">
          {busy ? "Saving your record…" : ""}
        </p>
      </form>
    </section>
  );
}
