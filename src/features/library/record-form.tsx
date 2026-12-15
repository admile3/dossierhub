"use client";
import { useEffect, useLayoutEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ExternalLink } from "lucide-react";
import {
  PanelSection,
  PanelEmptyState,
} from "@/components/shared/panel-section";
import { TagPicker } from "@/features/tags/tag-picker";
import type { TagLabel } from "@/schemas/tag";
import { normalizeTagName } from "@/schemas/tag";
import { useToast } from "@/components/shared/toast-provider";
import {
  usePanelDraft,
  type DraftGuard,
} from "@/components/shared/use-panel-draft";
import type { Confirmation } from "@/components/shared/confirmation";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import { Tabs } from "@/components/shared/visual";
import { RecordModal } from "./record-modal";
import { FileSelection } from "@/features/attachments/file-selection";
import { Attachments } from "@/features/attachments/attachments";
import {
  uploadEvidence,
  fileSelectionError,
  type UploadAttempt,
} from "@/features/attachments/upload-files";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { LocalTimestamp, RecordBadges, RecordContent } from "./record-detail";
import {
  academicRecordInputSchema,
  recordIdSchema,
  recordCategories,
  type AcademicRecord,
  type AcademicRecordInput,
} from "@/schemas/record";

export type RecordSection = "details" | "attachments" | "links" | "tags";
export type RecordEditorGuard = {
  dirty: boolean;
  busy: boolean;
  leave: DraftGuard;
  openSection: (section: RecordSection, edit?: boolean) => void;
};
type Props = {
  record?: AcademicRecord;
  onPersisted?: (id: string) => void;
  onSaved: (id: string) => Promise<void>;
  onCancel: () => void;
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
  onGuardChange?: (guard: RecordEditorGuard | null) => void;
  panel?: boolean;
  readOnly?: boolean;
  initialSection?: RecordSection;
  targetId?: string;
  onAfterClose?: () => void;
  onConfirmationChange?: (value: Confirmation | undefined) => void;
};
export function RecordForm({
  record,
  onSaved,
  onPersisted,
  onCancel,
  onStateChange,
  onGuardChange,
  panel = false,
  readOnly = false,
  initialSection = "details",
  targetId,
  onAfterClose = () => {},
  onConfirmationChange,
}: Props) {
  const toast = useToast();
  const formId = useId();
  const tagSection = useRef<HTMLDivElement>(null);
  const focusTitle = useRef(false);
  const focusTagPicker = useRef(false);
  const [editing, setEditing] = useState(!readOnly);
  const [sectionChoice, setSectionChoice] = useState({
    origin: initialSection,
    value: initialSection,
  });
  const section =
    sectionChoice.origin === initialSection
      ? sectionChoice.value
      : initialSection;
  function setSection(value: RecordSection) {
    if (value === "attachments" || section === "attachments")
      setAttachmentsVisited(true);
    setSectionChoice({ origin: initialSection, value });
  }
  const [selectedTags, setSelectedTags] = useState<TagLabel[]>(
    record?.resolvedTags ??
      record?.tags.map((id) => ({
        id,
        name: "Unavailable tag",
        status: "unavailable" as const,
      })) ??
      [],
  );
  const [files, setFiles] = useState<File[]>([]);
  const attempts = useRef(new Map<File, UploadAttempt>());
  const parentId = useRef(record?.id);
  const unconfirmedCreate = useRef(false);
  const [contributors, setContributors] = useState(
    record?.collaborators.join(", ") ?? "",
  );
  const parentFields = useRef<string | null>(null);
  const createdTags = useRef(new Map<string, TagLabel>());
  const [durableId, setDurableId] = useState(record?.id);
  const [progress, setProgress] = useState("");
  const [attachmentState, setAttachmentState] = useState({
    dirty: false,
    busy: false,
  });
  const [attachmentsVisited, setAttachmentsVisited] = useState(
    initialSection === "attachments",
  );

  const [refresh, setRefresh] = useState(0);
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {},
  );
  const [tagBusy, setTagBusy] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const initial: AcademicRecordInput = {
    category: record?.category ?? "publication",
    title: record?.title ?? "",
    description: record?.description ?? "",
    accomplishmentDate: record?.accomplishmentDate ?? "",
    startDate: record?.startDate ?? "",
    endDate: record?.endDate ?? "",
    organization: record?.organization ?? "",
    collaborators: record?.collaborators ?? [],
    externalUrl: record?.externalUrl ?? "",
    tags: record?.tags ?? [],
  };
  const lifecycle = usePanelDraft({
    initial,
    onClose: onCancel,
    externalHistory: true,
    externalDirty: files.length > 0 || attachmentState.dirty,
    externalBusy: tagBusy || attachmentState.busy,
    saveAvailable: !attachmentState.dirty,
    leaveDescription: persisted
      ? "Your record and successful documents are already saved. Discard abandons only unsaved edits and selected files; it does not delete saved data."
      : "Keep editing, discard unsaved edits and locally selected files, or save everything before leaving. Selected files do not survive a browser restart.",
    validate(value) {
      if (attachmentState.dirty) {
        setSection("attachments");
        throw Error(
          "Finish or cancel the document rename before saving or leaving.",
        );
      }
      const validated = academicRecordInputSchema.safeParse({
        ...value,
        tags: selectedTags
          .filter((t) => !t.id.startsWith("draft:"))
          .map((t) => t.id),
      });
      if (!validated.success) {
        const errors = validated.error.flatten().fieldErrors;
        setFields(errors);
        const name = Object.keys(errors)[0];
        setSection(
          name === "externalUrl"
            ? "links"
            : name === "tags"
              ? "tags"
              : "details",
        );
        setTimeout(() => document.getElementById(`record-${name}`)?.focus(), 0);
        throw Error("Check the highlighted fields.");
      }
      const fileError = fileSelectionError(files);
      if (fileError) {
        setSection("attachments");
        throw Error(fileError);
      }
      if (selectedTags.length > 30) {
        setSection("tags");
        throw Error("Choose at most 30 tags.");
      }
      setFields({});
      return { ...validated.data, tags: value.tags };
    },
    async save(value) {
      if (!parentId.current && unconfirmedCreate.current)
        throw Error(
          "Creation was not confirmed. Check your library before creating another record; automatic retry is blocked to avoid duplicates.",
        );
      const tags: string[] = [];
      for (const tag of selectedTags) {
        if (!tag.id.startsWith("draft:")) {
          tags.push(tag.id);
          continue;
        }
        let confirmed = createdTags.current.get(normalizeTagName(tag.name));
        if (!confirmed) {
          const response = await fetch("/api/tags", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: tag.name }),
          });
          const body = await response.json();
          if (!response.ok) {
            setSection("tags");
            throw Error(
              body.error ??
                "Unable to create tag. Confirmed tags remain in your registry.",
            );
          }
          confirmed = body as TagLabel;
          createdTags.current.set(normalizeTagName(tag.name), confirmed);
        }
        tags.push(confirmed.id);
      }
      const input = academicRecordInputSchema.parse({
        ...value,
        tags: [...new Set(tags)],
      });
      const signature = JSON.stringify(input);
      if (parentFields.current !== signature) {
        setProgress("Saving your record…");
        if (!parentId.current) unconfirmedCreate.current = true;
        const response = await fetch(
          parentId.current
            ? `/api/academic-records/${parentId.current}`
            : "/api/academic-records",
          {
            method: parentId.current ? "PUT" : "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: signature,
          },
        ).catch(() => {
          throw Error(
            parentId.current
              ? "Check your connection. The record update could not be confirmed; inspect it before retrying."
              : "Check your connection and your library before retrying. A creation response may have been lost.",
          );
        });
        const body = await response.json();
        if (!response.ok) {
          setProgress("");
          toast.error("Unable to save record");
          if (response.status < 500) unconfirmedCreate.current = false;
          setFields(body.fields ?? {});
          const invalid = Object.keys(body.fields ?? {})[0];
          setSection(
            invalid === "externalUrl"
              ? "links"
              : invalid === "tags"
                ? "tags"
                : "details",
          );
          throw Error(
            body.error ??
              "Unable to save record. Check your library before retrying an unconfirmed creation.",
          );
        }
        const confirmed = recordIdSchema.safeParse(body.id);
        if (!confirmed.success)
          throw Error(
            "The save response could not identify the record. Inspect your library before retrying.",
          );
        parentId.current = confirmed.data;
        unconfirmedCreate.current = false;
        parentFields.current = signature;
        setDurableId(body.id);
        setPersisted(true);
        onPersisted?.(body.id);
      }
      const id = parentId.current!;
      if (files.length) {
        setSection("attachments");
        const outcome = await uploadEvidence(
          id,
          files,
          setProgress,
          attempts.current,
        );
        setFiles(outcome.failures.map((failure) => failure.file));
        setRefresh((v) => v + 1);
        if (outcome.failures.length)
          throw Error(
            `Record saved. ${outcome.uploaded.length} files uploaded and verified; ${outcome.failures.length} failed. ${outcome.failures.map((failure) => failure.message).join(" ")} Retry Save record to resume; successful files are preserved.`,
          );
      }
      setProgress("Record and selected documents saved.");
      toast.success(record ? "Record saved" : "Record created");
      await onSaved(id);
    },
  });
  useLayoutEffect(() => {
    onConfirmationChange?.(lifecycle.confirmation);
  }, [lifecycle.confirmation, onConfirmationChange]);
  useLayoutEffect(
    () => () => onConfirmationChange?.(undefined),
    [onConfirmationChange],
  );
  useLayoutEffect(() => {
    onGuardChange?.({
      dirty: lifecycle.dirty,
      busy: lifecycle.busy,
      leave: lifecycle.requestLeave,
      openSection: (next, edit = false) => {
        setSection(next);
        if (edit) setEditing(true);
      },
    });
  });
  useLayoutEffect(() => () => onGuardChange?.(null), [onGuardChange]);
  useEffect(() => {
    onStateChange?.({ dirty: lifecycle.dirty, busy: lifecycle.busy });
  }, [lifecycle.dirty, lifecycle.busy, onStateChange]);
  useEffect(
    () => () => onStateChange?.({ dirty: false, busy: false }),
    [onStateChange],
  );

  useLayoutEffect(() => {
    if (editing && focusTitle.current) {
      focusTitle.current = false;
      document
        .getElementById(formId)
        ?.querySelector<HTMLInputElement>("#record-title")
        ?.focus();
    }
    if (editing && focusTagPicker.current) {
      focusTagPicker.current = false;
      tagSection.current
        ?.querySelector<HTMLInputElement>('[role="combobox"]')
        ?.focus();
    }
  });
  const change = (name: keyof AcademicRecordInput, value: string | string[]) =>
    lifecycle.setDraft((old) => ({ ...old, [name]: value }));
  function field(
    name: keyof AcademicRecordInput,
    label: string,
    type = "text",
    required = false,
    maxLength?: number,
  ) {
    const value = lifecycle.draft[name];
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
          value={
            name === "collaborators"
              ? contributors
              : Array.isArray(value)
                ? value.join(", ")
                : value
          }
          onChange={(e) => {
            if (name === "collaborators") setContributors(e.target.value);
            change(
              name,
              name === "collaborators"
                ? e.target.value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean)
                : e.target.value,
            );
          }}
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
  const footer = (
    <div className="record-workspace-footer">
      {record && (
        <div className="muted-text text-sm">
          Created: <LocalTimestamp value={record.createdAt} compact />
          <br />
          Updated: <LocalTimestamp value={record.updatedAt} compact />
        </div>
      )}
      <div className="record-footer-actions">
        <button
          type="button"
          className="button button-secondary"
          onClick={() => lifecycle.requestLeave(onCancel)}
          disabled={lifecycle.busy}
        >
          {editing ? "Cancel" : "Close"}
        </button>
        {(editing || files.length > 0) && (
          <>
            <button
              type="button"
              className="button button-secondary"
              disabled={lifecycle.busy}
              onClick={() => lifecycle.saveAndLeave(onCancel)}
            >
              Save & Exit
            </button>
            <button
              type="submit"
              form={formId}
              className="button"
              disabled={lifecycle.busy}
            >
              {lifecycle.busy ? "Saving…" : "Save record"}
            </button>
          </>
        )}
      </div>
    </div>
  );
  const body = (
    <>
      {record && !editing && (
        <div className="record-reading-tools">
          <RecordBadges record={record} />
          {section === "details" && (
            <button
              type="button"
              className="button"
              disabled={lifecycle.busy}
              onClick={() => {
                focusTitle.current = true;
                setEditing(true);
              }}
            >
              Edit record
            </button>
          )}
        </div>
      )}
      {(record?.workspaceIds?.length ?? 0) > 1 && (
        <p className="muted-text text-sm record-sharing-note">
          Shared across {record?.workspaceIds?.length} workspaces. Changes to
          this record and its documents apply in all of them.
        </p>
      )}
      <Tabs
        label="Record sections"
        value={section[0].toUpperCase() + section.slice(1)}
        onChange={(v) => setSection(v.toLowerCase() as RecordSection)}
        options={["Details", "Attachments", "Links", "Tags"]}
        panelId={formId}
      />
      {lifecycle.error && (
        <p role="alert" className="auth-error ui-message">
          {lifecycle.error}
        </p>
      )}
      {persisted && (
        <p role="status" className="muted-text text-sm">
          Record saved. Successful documents remain saved even if another file
          fails.
        </p>
      )}
      <p role="status" aria-live="polite" className="text-sm">
        {lifecycle.busy
          ? `${attachmentState.busy ? "Updating a supporting document…" : progress || "Saving your record…"} Please wait before closing or navigating away.`
          : progress}
      </p>
      <form
        role="tabpanel"
        aria-label={`${section} section`}
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          void lifecycle.submit();
        }}
        aria-busy={lifecycle.busy}
        noValidate
      >
        <fieldset disabled={lifecycle.busy} className="min-w-0">
          <div hidden={section !== "details"} className="ui-stack">
            {record && !editing ? (
              <RecordContent record={record} detailsOnly />
            ) : (
              <div className="record-editor">
                <section aria-label="Record identity">
                  {field("title", "Title", "text", true, 300)}
                  <div className="record-field-pair">
                    <div className="form-field">
                      <label htmlFor="record-category">
                        Category (required)
                      </label>
                      <select
                        id="record-category"
                        value={lifecycle.draft.category}
                        onChange={(e) => change("category", e.target.value)}
                        aria-invalid={!!fields.category}
                        aria-describedby={
                          fields.category ? "error-category" : undefined
                        }
                      >
                        {Object.entries(recordCategories).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                      {fields.category && (
                        <p id="error-category" className="auth-error">
                          {fields.category.join(" ")}
                        </p>
                      )}
                    </div>
                    {field(
                      "accomplishmentDate",
                      "Accomplishment date",
                      "date",
                      true,
                    )}
                  </div>
                </section>
                <section aria-labelledby={formId + "-context"}>
                  <h3 id={formId + "-context"}>Academic context</h3>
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
                  <p className="muted-text text-sm">
                    Up to 50 contributors, 200 characters each.
                  </p>
                  <div className="record-field-pair">
                    {field("startDate", "Start date", "date")}
                    {field("endDate", "End date", "date")}
                  </div>
                </section>
                <section aria-label="Narrative">
                  <div className="form-field">
                    <label htmlFor="record-description">Description</label>
                    <textarea
                      id="record-description"
                      rows={7}
                      aria-invalid={!!fields.description}
                      aria-describedby={
                        fields.description ? "error-description" : undefined
                      }
                      maxLength={10000}
                      value={lifecycle.draft.description}
                      onChange={(e) => change("description", e.target.value)}
                    />
                    {fields.description && (
                      <p id="error-description" className="auth-error">
                        {fields.description.join(" ")}
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
          <div hidden={section !== "attachments"} className="ui-stack">
            <PanelSection
              title="Supporting documents"
              titleId={`${formId}-attachments-heading`}
              description={
                durableId
                  ? "Save record to upload selected files. Leaving or refreshing clears your selection."
                  : "Files upload after the record is saved. Refreshing clears your selection."
              }
            >
              <FileSelection
                files={files}
                onChange={setFiles}
                disabled={lifecycle.busy}
              />
              {!!files.length && (
                <p className="muted-text text-sm">
                  {files.length} selected files awaiting upload or recovery.
                  Removing a selection keeps any existing upload history.
                </p>
              )}
            </PanelSection>
          </div>
          <div hidden={section !== "links"} className="ui-stack">
            <PanelSection
              title="Links"
              description="Copy a link to this record or open its external reference."
            >
              {durableId ? (
                <div className="surface-card ui-panel-reference">
                  <div className="ui-inline flex min-w-0 items-start">
                    <BookOpen size={20} aria-hidden="true" />
                    <div className="min-w-0">
                      <h4 className="font-semibold">
                        Internal record reference
                      </h4>
                      <p className="muted-text text-sm break-words">
                        {lifecycle.draft.title.trim() ||
                          record?.title ||
                          "Saved record"}
                      </p>
                      <p className="muted-text text-sm">
                        Available to your account.
                      </p>
                    </div>
                  </div>
                  <CopyReferenceLink
                    reference={{ type: "academicRecord", id: durableId }}
                    title={
                      lifecycle.draft.title.trim() ||
                      record?.title ||
                      "Saved record"
                    }
                  />
                </div>
              ) : (
                <PanelEmptyState
                  title="Record link available after saving"
                  description="Save this record to create its internal reference link."
                />
              )}
              {editing ? (
                <div className="surface-card">
                  {field(
                    "externalUrl",
                    "External reference URL",
                    "url",
                    false,
                    2048,
                  )}
                </div>
              ) : record?.externalUrl ? (
                <div className="surface-card ui-panel-reference">
                  <h4 className="font-semibold">External reference</h4>
                  <a
                    className="text-link ui-inline flex min-w-0 items-start"
                    href={record.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={18} aria-hidden="true" />
                    <span className="break-all">{record.externalUrl}</span>
                  </a>
                </div>
              ) : (
                <PanelEmptyState
                  title="No external reference"
                  description="Edit this record to add an optional reference URL."
                />
              )}
            </PanelSection>
          </div>
          <div
            ref={tagSection}
            hidden={section !== "tags"}
            className="ui-stack"
          >
            <PanelSection
              title="Global Tags"
              count={
                editing
                  ? `${selectedTags.length} selected`
                  : `${selectedTags.length} assigned`
              }
              description="Reusable labels for finding and organizing this record."
              action={
                editing ? (
                  <Link
                    className="button button-secondary"
                    href="/library/tags"
                  >
                    Manage tags
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      focusTagPicker.current = true;
                      setEditing(true);
                    }}
                  >
                    Edit tags
                  </button>
                )
              }
            >
              {editing ? (
                <TagPicker
                  value={selectedTags}
                  onChange={(tags) => {
                    setSelectedTags(tags);
                    change(
                      "tags",
                      tags.map((t) => t.id),
                    );
                  }}
                  onBusyChange={setTagBusy}
                  stagedIds={selectedTags
                    .filter((t) => t.id.startsWith("draft:"))
                    .map((t) => t.id)}
                  onCreate={(name) => ({
                    id: `draft:${normalizeTagName(name)}`,
                    name,
                    status: "active",
                  })}
                  creationHint="New tags are saved with the record. Confirmed registry tags remain if a later save fails."
                />
              ) : selectedTags.length ? (
                <div className="surface-card">
                  <ul className="record-chips">
                    {selectedTags.map((tag) => (
                      <li key={tag.id}>
                        {tag.name}
                        {tag.status === "archived" ? " (archived)" : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <PanelEmptyState
                  title="No tags assigned"
                  description="Use Edit tags to choose reusable labels for this record."
                />
              )}
              {fields.tags && (
                <p role="alert" className="auth-error">
                  {fields.tags.join(" ")}
                </p>
              )}
              {!!record?.legacyTags?.length && (
                <p className="muted-text text-sm">
                  Legacy labels (not assigned): {record.legacyTags.join(", ")}.
                  Labels are not converted automatically.
                </p>
              )}
            </PanelSection>
          </div>
        </fieldset>
        {!panel && footer}
      </form>
      {durableId && (attachmentsVisited || section === "attachments") && (
        <div hidden={section !== "attachments"}>
          <fieldset disabled={lifecycle.busy} className="min-w-0">
            <Attachments
              key={`${durableId}-${refresh}`}
              recordId={durableId}
              targetId={targetId}
              hideUpload
              headingId={`${formId}-attachments-heading`}
              onStateChange={setAttachmentState}
            />
          </fieldset>
        </div>
      )}
    </>
  );
  const title = record
    ? editing
      ? "Edit record"
      : record.title
    : "Add academic record";
  return (
    <>
      {panel ? (
        <div
          className="record-workspace-host"
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented) {
              event.preventDefault();
              lifecycle.requestLeave(onCancel);
            }
          }}
        >
          <WorkingPanel
            title={title}
            eyebrow="ACADEMIC RECORD"
            onClose={() => lifecycle.requestLeave(onCancel)}
            onAfterClose={onAfterClose}
            closeDisabled={lifecycle.busy}
            footer={footer}
          >
            {body}
          </WorkingPanel>
        </div>
      ) : (
        <section aria-labelledby="record-form-heading">
          <h2 id="record-form-heading" tabIndex={-1} className="record-title">
            {title}
          </h2>
          {body}
        </section>
      )}
      {lifecycle.confirmation && !onConfirmationChange && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow=""
          className="record-confirmation-modal"
          message=""
          onRequestClose={lifecycle.confirmation.onCancel}
          onAfterClose={() => {}}
          confirmation={lifecycle.confirmation}
        >
          <span />
        </RecordModal>
      )}
    </>
  );
}
