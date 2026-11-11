"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import {
  usePanelDraft,
  type DraftGuard,
} from "@/components/shared/use-panel-draft";
import { RecordModal } from "@/features/library/record-modal";
import { LocalTimestamp } from "@/features/library/record-detail";
import { tagNameSchema, type GlobalTag } from "@/schemas/tag";

/** Registry editing only: assignments remain owned by their containing modules. */
export function TagEditor({
  tag,
  onSave,
  onClose,
  onAfterClose,
  onGuard,
  onBusyChange,
  externalBusy,
}: {
  tag: GlobalTag | null;
  onSave: (name: string, tag?: GlobalTag) => Promise<GlobalTag>;
  onClose: () => void;
  onAfterClose: () => void;
  onGuard: (guard: DraftGuard | null) => void;
  onBusyChange: (busy: boolean) => void;
  externalBusy: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const durable = useRef(tag);
  const [current, setCurrent] = useState(tag);
  const session = usePanelDraft({
    initial: { name: tag?.name ?? "" },
    validate: (draft) => {
      const parsed = tagNameSchema.safeParse(draft.name);
      if (!parsed.success) throw Error(parsed.error.issues[0].message);
      return { name: parsed.data };
    },
    save: async ({ name }) => {
      const saved = await onSave(name, durable.current ?? undefined);
      durable.current = saved;
      setCurrent(saved);
    },
    externalBusy,
    onClose,
  });
  useLayoutEffect(() => {
    onGuard(session.requestLeave);
    return () => onGuard(null);
  });
  useLayoutEffect(() => {
    onBusyChange(session.busy);
    return () => onBusyChange(false);
  }, [session.busy, onBusyChange]);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <>
      <WorkingPanel
        title={current ? "Edit tag" : "Create tag"}
        eyebrow="GLOBAL TAGS"
        autoFocus={false}
        onClose={() => session.requestLeave()}
        onAfterClose={onAfterClose}
        closeDisabled={session.busy}
        footer={
          <div className="flex flex-wrap items-center justify-end ui-inline">
            <button
              type="button"
              className="button button-secondary"
              disabled={session.busy}
              onClick={() => session.requestLeave()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={session.busy}
              onClick={() => session.saveAndLeave()}
            >
              Save &amp; Exit
            </button>
            <button
              type="submit"
              form={id}
              className="button"
              disabled={session.busy}
            >
              {session.busy ? "Saving…" : current ? "Save" : "Create tag"}
            </button>
          </div>
        }
      >
        <form
          id={id}
          onSubmit={(event) => {
            event.preventDefault();
            void session.submit();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              session.requestLeave();
            }
          }}
        >
          <fieldset
            disabled={session.busy}
            className="grid ui-stack tag-editor-fields"
          >
            <div className="form-field">
              <label htmlFor={`${id}-name`}>
                {current ? "Rename tag" : "New tag name"}
              </label>
              <input
                ref={input}
                id={`${id}-name`}
                value={session.draft.name}
                maxLength={64}
                required
                onChange={(event) =>
                  session.setDraft({ name: event.target.value })
                }
              />
            </div>
            <p className="muted-text text-sm">
              {current
                ? "Renaming preserves existing assignments."
                : "An existing active tag with the same normalized name will be reused."}
            </p>

            {current && (
              <div className="tag-editor-metadata">
                <span
                  className={`record-badge record-status-${current.status}`}
                >
                  {current.status === "active" ? "Active" : "Archived"}
                </span>
                <dl>
                  <div>
                    <dt>Created</dt>
                    <dd>
                      <LocalTimestamp value={current.createdAt} compact />
                    </dd>
                  </div>
                  <div>
                    <dt>Updated</dt>
                    <dd>
                      <LocalTimestamp value={current.updatedAt} compact />
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </fieldset>
          {session.error && (
            <p role="alert" className="auth-error">
              {session.error}
            </p>
          )}
          {session.saved && !session.error && (
            <p role="status" className="muted-text">
              Tag saved.
            </p>
          )}
        </form>
      </WorkingPanel>
      {session.confirmation && (
        <RecordModal
          titleId={`${id}-unsaved`}
          message=""
          confirmation={session.confirmation}
          onRequestClose={session.confirmation.onCancel}
          onAfterClose={() => {}}
        >
          <span id={`${id}-unsaved`} className="sr-only">
            Unsaved tag changes
          </span>
        </RecordModal>
      )}
    </>
  );
}
