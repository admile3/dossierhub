"use client";
import { z } from "zod";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  GraduationCap,
  Layers,
  TrendingUp,
  Plus,
  Trash2,
} from "lucide-react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import {
  usePanelDraft,
  type DraftGuard,
} from "@/components/shared/use-panel-draft";
import { RecordModal } from "@/features/library/record-modal";
import { PanelSection } from "@/components/shared/panel-section";
import {
  academicTrackTemplates,
  CURRENT_TRACK_TEMPLATE_VERSION,
  templateMilestoneCount,
} from "@/schemas/academic-track-templates";
import {
  trackMetadataSchema,
  trackInputSchema,
  milestoneFieldsSchema,
  institutionalStatuses,
  TRACK_LIMITS,
  type AcademicTrack,
  type TrackInput,
  type TrackTemplateIdentity,
} from "@/schemas/academic-track";
import {
  editableMilestone,
  milestoneFields,
  trackMetadata,
  newTrackId,
  trackTypeLabels,
  institutionalLabels,
} from "./track-fields";

function validateDraft<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue?.path[0] ?? "fields");
    throw Error(
      `Check ${field}: ${issue?.message ?? "review the entered information."}`,
    );
  }
  return parsed.data;
}
type Shared = {
  onClose: () => void;
  onAfterClose: () => void;
  onGuard: (guard: DraftGuard | null) => void;
  onReload: () => void;
  externalBusy?: boolean;
  readOnly?: boolean;
};
function useTrackDraft<T>(
  options: Parameters<typeof usePanelDraft<T>>[0],
  onGuard: Shared["onGuard"],
) {
  const session = usePanelDraft({ ...options, externalHistory: true });
  useLayoutEffect(() => {
    onGuard(session.requestLeave);
    return () => onGuard(null);
  });
  return session;
}
function Panel<T>({
  session,
  title,
  eyebrow,
  formId,
  onAfterClose,
  footer,
  children,
  back,
  onReload,
}: {
  session: ReturnType<typeof usePanelDraft<T>>;
  title: string;
  eyebrow: string;
  formId: string;
  onAfterClose: () => void;
  footer: ReactNode;
  children: ReactNode;
  back?: ReactNode;
  onReload: () => void;
}) {
  return (
    <>
      <WorkingPanel
        title={title}
        eyebrow={eyebrow}
        backAction={back}
        onClose={() => session.requestLeave()}
        onAfterClose={onAfterClose}
        closeDisabled={session.busy}
        footer={footer}
      >
        {session.error && (
          <div className="ui-stack" role="alert">
            <p className="auth-error">{session.error}</p>
            <p className="muted-text text-sm">
              Your draft is retained. Reloading current data requires leaving
              this editor.
            </p>
            <button
              className="button button-secondary"
              type="button"
              disabled={session.busy}
              onClick={onReload}
            >
              Reload current data
            </button>
          </div>
        )}
        {session.saved && (
          <p role="status" className="muted-text text-sm">
            Changes saved.
          </p>
        )}
        <div className="track-editor-content" data-form={formId}>
          {children}
        </div>
      </WorkingPanel>
      {session.confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="UNSAVED CHANGES"
          closeLabel="Cancel unsaved-changes confirmation"
          onRequestClose={session.confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
          confirmation={session.confirmation}
        >
          <span />
        </RecordModal>
      )}
    </>
  );
}
function MetadataFields({
  value,
  onChange,
  workspaceName,
}: {
  value: ReturnType<typeof trackMetadataSchema.parse>;
  onChange: (value: ReturnType<typeof trackMetadataSchema.parse>) => void;
  workspaceName: string;
}) {
  const set = (key: keyof typeof value, newValue: string) =>
    onChange({ ...value, [key]: newValue });
  return (
    <>
      <label className="form-field">
        <span>Track name *</span>
        <input
          required
          maxLength={150}
          value={value.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </label>
      <label className="form-field">
        <span>Track type</span>
        <select
          aria-label="Track type"
          value={value.type}
          onChange={(e) => set("type", e.target.value)}
        >
          {Object.entries(trackTypeLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted-text text-sm">Workspace: {workspaceName}</p>
      <label className="form-field">
        <span>Description</span>
        <textarea
          aria-label="Description"
          rows={3}
          maxLength={5000}
          value={value.description}
          onChange={(e) => set("description", e.target.value)}
        />
      </label>
      <div className="track-form-columns">
        <label className="form-field">
          <span>Start date</span>
          <input
            type="date"
            value={value.startDate}
            onChange={(e) => set("startDate", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Target completion date</span>
          <input
            type="date"
            value={value.targetDate}
            onChange={(e) => set("targetDate", e.target.value)}
          />
        </label>
      </div>
      <label className="form-field">
        <span>Track status</span>
        <select
          aria-label="Track status"
          value={value.status}
          onChange={(e) => set("status", e.target.value)}
        >
          <option value="active">Active</option>
          <option value="paused">Paused</option>
        </select>
      </label>
    </>
  );
}
export function CreateTrackEditor({
  workspaceName,
  onCreate,
  onCreated,
  ...shared
}: Shared & {
  workspaceName: string;
  onCreate: (value: {
    creationId: string;
    template: TrackTemplateIdentity;
    fields: ReturnType<typeof trackMetadataSchema.parse>;
  }) => Promise<{ id: string }>;
  onCreated: (id: string) => void;
}) {
  const formId = useId(),
    [step, setStep] = useState(0),
    [creationId] = useState(newTrackId),
    created = useRef<string | null>(null);
  const session = useTrackDraft(
    {
      initial: {
        template: "phd_completion" as TrackTemplateIdentity["id"],
        fields: trackMetadataSchema.parse({
          name: academicTrackTemplates.phd_completion.name,
          type: academicTrackTemplates.phd_completion.type,
        }),
      },
      validate(value) {
        const fields = validateDraft(trackMetadataSchema, value.fields);
        validateDraft(trackInputSchema, {
          ...fields,
          phases: [],
          milestones: [],
        });
        return { ...value, fields };
      },
      save: async (value) => {
        const result = await onCreate({
          creationId,
          template: {
            id: value.template,
            version: CURRENT_TRACK_TEMPLATE_VERSION,
          },
          fields: value.fields,
        });
        created.current = result.id;
      },
      onClose: shared.onClose,
      externalBusy: shared.externalBusy,
    },
    shared.onGuard,
  );
  const icons = {
    phd_completion: GraduationCap,
    tenure: Layers,
    academic_promotion: TrendingUp,
    blank: Plus,
  };
  function choose(template: TrackTemplateIdentity["id"]) {
    session.setDraft((old) => ({
      ...old,
      template,
      fields: {
        ...old.fields,
        name:
          old.fields.name === academicTrackTemplates[old.template].name
            ? academicTrackTemplates[template].name
            : old.fields.name,
        type: academicTrackTemplates[template].type,
      },
    }));
  }
  return (
    <Panel
      session={session}
      title={step ? "Configure Track" : "Select a Template"}
      eyebrow="CREATE TRACK"
      formId={formId}
      onAfterClose={shared.onAfterClose}
      onReload={shared.onReload}
      back={
        step ? (
          <button
            type="button"
            className="button button-text panel-back"
            disabled={session.busy}
            onClick={() => setStep(0)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Templates
          </button>
        ) : undefined
      }
      footer={
        <>
          <button
            className="button button-secondary panel-cancel-action"
            disabled={session.busy}
            onClick={() => session.requestLeave()}
          >
            Cancel
          </button>
          {step ? (
            <button
              type="submit"
              form={formId}
              className="button"
              disabled={session.busy}
            >
              {session.busy ? "Creating…" : "Create Track"}
            </button>
          ) : (
            <button
              type="button"
              className="button"
              disabled={session.busy}
              onClick={() => setStep(1)}
            >
              Continue
            </button>
          )}
        </>
      }
    >
      <p className="muted-text text-sm">
        Choose a predefined template or start blank. All templates are
        customizable starting points; institutional requirements may vary.
      </p>
      {!step ? (
        <fieldset className="track-template-options" disabled={session.busy}>
          <legend className="sr-only">Track template</legend>
          {Object.entries(academicTrackTemplates).map(([key, template]) => {
            const id = key as TrackTemplateIdentity["id"],
              Icon = icons[id];
            return (
              <label
                key={id}
                className={`track-template-card ${session.draft.template === id ? "is-selected" : ""}`}
              >
                <Icon size={26} aria-hidden="true" />
                <span>
                  <strong>{template.name}</strong>
                  <span>{template.description}</span>
                  {template.phases.length > 0 && (
                    <small>
                      Phases: {template.phases.join(", ")} ·{" "}
                      {templateMilestoneCount({
                        id,
                        version: CURRENT_TRACK_TEMPLATE_VERSION,
                      })}{" "}
                      initial milestones
                    </small>
                  )}
                </span>
                <input
                  type="radio"
                  name={`${formId}-template`}
                  value={id}
                  checked={session.draft.template === id}
                  onChange={() => choose(id)}
                />
              </label>
            );
          })}
        </fieldset>
      ) : (
        <form
          id={formId}
          className="ui-stack"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void session.submit().then((ok) => {
              if (ok && created.current) onCreated(created.current);
            });
          }}
        >
          <fieldset className="ui-stack" disabled={session.busy}>
            <legend className="sr-only">Configure track</legend>
            <MetadataFields
              value={session.draft.fields}
              workspaceName={workspaceName}
              onChange={(fields) =>
                session.setDraft((old) => ({ ...old, fields }))
              }
            />
          </fieldset>
          <p className="muted-text text-sm">
            You can customize phases and milestones after creation.
          </p>
          <button
            type="button"
            className="button button-text"
            disabled={session.busy}
            onClick={() => session.requestLeave(() => onCreated(creationId))}
          >
            Check for an existing creation
          </button>
        </form>
      )}
    </Panel>
  );
}
export function TrackEditor({
  track,
  workspaceName,
  onSave,
  ...shared
}: Shared & {
  track: AcademicTrack;
  workspaceName: string;
  onSave: (fields: TrackInput, revision: number) => Promise<void>;
}) {
  const readOnly = track.archived || !!shared.readOnly;
  const formId = useId(),
    revision = useRef(track.revision),
    [phaseName, setPhaseName] = useState("");
  const session = useTrackDraft(
    {
      initial: { fields: trackMetadata(track), phases: track.phases },
      validate(value) {
        if (phaseName.trim())
          throw Error("Add the new phase or clear its name before saving.");
        const phases = value.phases;
        const phaseIds = new Set(phases.map((p) => p.id));
        const parsed = validateDraft(trackInputSchema, {
          ...value.fields,
          phases,
          milestones: track.milestones.map((m) => ({
            ...editableMilestone(m),
            phaseId: m.phaseId && phaseIds.has(m.phaseId) ? m.phaseId : null,
          })),
        });
        return {
          fields: trackMetadataSchema.parse(value.fields),
          phases: parsed.phases,
        };
      },
      save: async (value) => {
        const ids = new Set(value.phases.map((p) => p.id));
        await onSave(
          trackInputSchema.parse({
            ...value.fields,
            phases: value.phases,
            milestones: track.milestones.map((m) => ({
              ...editableMilestone(m),
              phaseId: m.phaseId && ids.has(m.phaseId) ? m.phaseId : null,
            })),
          }),
          revision.current,
        );
        revision.current++;
      },
      onClose: shared.onClose,
      externalBusy: shared.externalBusy,
      externalDirty: !!phaseName.trim(),
      saveAvailable: !readOnly,
    },
    shared.onGuard,
  );
  const move = (index: number, direction: number) =>
    session.setDraft((old) => {
      const phases = [...old.phases];
      [phases[index], phases[index + direction]] = [
        phases[index + direction],
        phases[index],
      ];
      return { ...old, phases };
    });
  return (
    <Panel
      session={session}
      title="Edit Track"
      eyebrow="ACADEMIC TRACK"
      formId={formId}
      onReload={shared.onReload}
      onAfterClose={shared.onAfterClose}
      footer={
        <>
          <button
            className="button button-secondary panel-cancel-action"
            disabled={session.busy}
            onClick={() => session.requestLeave()}
          >
            Discard
          </button>
          {!readOnly && (
            <>
              <button
                className="button button-secondary"
                disabled={session.busy}
                onClick={() => session.saveAndLeave()}
              >
                Save & Exit
              </button>
              <button
                form={formId}
                type="submit"
                className="button"
                disabled={session.busy}
              >
                {session.busy ? "Saving…" : "Save Changes"}
              </button>
            </>
          )}
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="ui-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!readOnly) void session.submit();
        }}
      >
        <fieldset className="ui-stack" disabled={session.busy || readOnly}>
          <legend className="sr-only">Track information</legend>
          <MetadataFields
            workspaceName={workspaceName}
            value={session.draft.fields}
            onChange={(fields) =>
              session.setDraft((old) => ({ ...old, fields }))
            }
          />
          <PanelSection
            title="Phases / Groups"
            description="Rename or reorder groups. Removing a group keeps its milestones under Ungrouped."
          >
            <div className="ui-stack">
              {session.draft.phases.map((phase, index) => (
                <div className="track-phase-editor-row" key={phase.id}>
                  <input
                    aria-label={`Phase ${index + 1} name`}
                    maxLength={100}
                    value={phase.name}
                    onChange={(e) =>
                      session.setDraft((old) => ({
                        ...old,
                        phases: old.phases.map((p) =>
                          p.id === phase.id
                            ? { ...p, name: e.target.value }
                            : p,
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="workspace-icon-button"
                    aria-label={`Move ${phase.name} phase up`}
                    disabled={!index}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="workspace-icon-button"
                    aria-label={`Move ${phase.name} phase down`}
                    disabled={index === session.draft.phases.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="workspace-icon-button"
                    aria-label={`Remove ${phase.name} phase`}
                    onClick={() =>
                      session.setDraft((old) => ({
                        ...old,
                        phases: old.phases.filter((p) => p.id !== phase.id),
                      }))
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <label className="form-field">
                <span>New phase name</span>
                <input
                  maxLength={100}
                  value={phaseName}
                  onChange={(e) => setPhaseName(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="button button-secondary"
                disabled={
                  !phaseName.trim() ||
                  session.draft.phases.length >= TRACK_LIMITS.phases
                }
                onClick={() => {
                  session.setDraft((old) => ({
                    ...old,
                    phases: [
                      ...old.phases,
                      { id: newTrackId(), name: phaseName.trim() },
                    ],
                  }));
                  setPhaseName("");
                }}
              >
                Add Phase
              </button>
            </div>
          </PanelSection>
        </fieldset>
      </form>
    </Panel>
  );
}
export function MilestoneEditor({
  track,
  milestoneId,
  onSave,
  onDelete,
  onManagePhases,
  ...shared
}: Shared & {
  track: AcademicTrack;
  milestoneId?: string;
  onSave: (
    fields: ReturnType<typeof milestoneFieldsSchema.parse>,
    revision: number,
    milestoneId?: string,
  ) => Promise<{ milestoneId: string }>;
  onDelete: (revision: number, milestoneId: string) => void;
  onManagePhases: () => void;
}) {
  const milestone = track.milestones.find((m) => m.id === milestoneId),
    formId = useId(),
    revision = useRef(track.revision),
    readOnly = track.archived || !!shared.readOnly;
  const [persistedId, setPersistedId] = useState(milestoneId),
    savedId = useRef(milestoneId);
  const initial = milestoneFields(milestone);
  if (!milestone) {
    initial.title = "";
    initial.phaseId = track.phases[0]?.id ?? null;
  }
  const session = useTrackDraft(
    {
      initial,
      validate(value) {
        return validateDraft(milestoneFieldsSchema, value);
      },
      save: async (value) => {
        const result = await onSave(value, revision.current, savedId.current);
        savedId.current = result.milestoneId;
        setPersistedId(result.milestoneId);
        revision.current++;
      },
      onClose: shared.onClose,
      externalBusy: shared.externalBusy,
      saveAvailable: !readOnly,
    },
    shared.onGuard,
  );
  const set = (key: keyof typeof initial, value: unknown) =>
    session.setDraft((old) => ({ ...old, [key]: value }));
  return (
    <Panel
      session={session}
      title={milestone?.title ?? "New Milestone"}
      eyebrow={
        readOnly
          ? track.archived
            ? "ARCHIVED MILESTONE"
            : "READ-ONLY MILESTONE"
          : "EDIT MILESTONE"
      }
      formId={formId}
      onReload={shared.onReload}
      onAfterClose={shared.onAfterClose}
      footer={
        <div className="track-milestone-footer">
          <div className="track-milestone-footer-layout">
            {persistedId && !readOnly && (
              <button
                type="button"
                className="button button-danger track-milestone-delete"
                disabled={session.busy}
                onClick={() =>
                  persistedId && onDelete(revision.current, persistedId)
                }
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete Milestone
              </button>
            )}
            <button
              className="button button-text track-milestone-discard"
              disabled={session.busy}
              onClick={() => session.requestLeave()}
            >
              {readOnly ? "Close" : "Discard"}
            </button>
            {!readOnly && (
              <div className="track-milestone-save-actions">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={session.busy}
                  onClick={() => session.saveAndLeave()}
                >
                  Save & Exit
                </button>
                <button
                  className="button"
                  type="submit"
                  form={formId}
                  disabled={session.busy}
                >
                  {session.busy ? "Saving…" : "Save Changes"}
                </button>
              </div>
            )}
          </div>
        </div>
      }
    >
      <form
        id={formId}
        noValidate
        className="ui-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!readOnly) void session.submit();
        }}
      >
        <fieldset className="ui-stack" disabled={session.busy || readOnly}>
          <legend className="sr-only">Milestone information</legend>
          <label className="form-field">
            <span>Title *</span>
            <input
              maxLength={200}
              required
              value={session.draft.title}
              onChange={(e) => set("title", e.target.value)}
            />
          </label>
          <div className="track-form-columns track-milestone-schedule">
            <div className="track-phase-field">
              <label className="form-field">
                <span>Phase / Group</span>
                <select
                  value={session.draft.phaseId ?? ""}
                  onChange={(e) => set("phaseId", e.target.value || null)}
                >
                  <option value="">Ungrouped</option>
                  {track.phases.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button button-text track-manage-phases"
                type="button"
                onClick={onManagePhases}
              >
                Manage phases in Edit Track
              </button>
            </div>
            <label className="form-field">
              <span>Target date</span>
              <input
                type="date"
                value={session.draft.targetDate}
                onChange={(e) => set("targetDate", e.target.value)}
              />
            </label>
          </div>
          <label className="form-field">
            <span>Description</span>
            <textarea
              aria-label="Description"
              rows={3}
              maxLength={1000}
              value={session.draft.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          <div className="track-milestone-status-fields">
            <fieldset className="track-completion-options">
              <legend>Completion (Self-Reported)</legend>
              {(["not_completed", "completed"] as const).map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={`${formId}-completion`}
                    checked={session.draft.completionStatus === value}
                    onChange={() => set("completionStatus", value)}
                  />
                  {value === "completed" ? "Completed" : "Not Completed"}
                </label>
              ))}
            </fieldset>
            <label className="form-field">
              <span>Institutional Status (User Reported)</span>
              <select
                aria-label="Institutional Status (User Reported)"
                value={session.draft.institutionalStatus}
                onChange={(e) => set("institutionalStatus", e.target.value)}
              >
                {institutionalStatuses.map((status) => (
                  <option key={status} value={status}>
                    {institutionalLabels[status]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="muted-text text-sm">
            Institutional decisions are recorded by you, not independently
            verified by DossierHub. They do not change completion progress.
          </p>
          <details
            open={
              !!(
                milestone?.decisionDate ||
                milestone?.reviewingBody ||
                milestone?.decisionNotes
              )
            }
          >
            <summary>Institutional decision details (optional)</summary>
            <div className="ui-stack">
              <label className="form-field">
                <span>Decision date</span>
                <input
                  type="date"
                  value={session.draft.decisionDate}
                  onChange={(e) => set("decisionDate", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Reviewing Institution / Body</span>
                <input
                  maxLength={300}
                  value={session.draft.reviewingBody}
                  onChange={(e) => set("reviewingBody", e.target.value)}
                />
              </label>
              <label className="form-field">
                <span>Decision notes</span>
                <textarea
                  aria-label="Decision notes"
                  rows={3}
                  maxLength={1000}
                  value={session.draft.decisionNotes}
                  onChange={(e) => set("decisionNotes", e.target.value)}
                />
              </label>
            </div>
          </details>
          <details>
            <summary>Completion criteria and existing links</summary>
            <label className="form-field">
              <span>Completion criteria</span>
              <textarea
                maxLength={1000}
                value={session.draft.criteria}
                onChange={(e) => set("criteria", e.target.value)}
              />
            </label>
            <p className="muted-text text-sm">
              {session.draft.requirements.length} requirement links ·{" "}
              {session.draft.tasks.length} task links ·{" "}
              {session.draft.relatedRecords.length} record links. Existing links
              are preserved; linking tools are planned.
            </p>
          </details>
        </fieldset>
      </form>
    </Panel>
  );
}
