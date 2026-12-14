"use client";
import { useEffect, useId, useRef, useState } from "react";
import { GraduationCap, Landmark } from "lucide-react";
import {
  workspaceTypes,
  workspaceInputSchema,
} from "@/schemas/academic-workspace";

const paths = [
  {
    type: "phd_defense",
    icon: GraduationCap,
    description:
      "Organize the work leading up to your doctoral defense and final dissertation submission.",
    details:
      "Dissertation planning, research milestones, committee preparation, defense scheduling, and final submission.",
  },
  {
    type: "tenure",
    icon: Landmark,
    description:
      "Build and maintain an organized portfolio of your academic contributions and achievements.",
    details:
      "Teaching, research, service, evidence collection, review requirements, and tenure dossier preparation.",
  },
] as const;
export function WorkspaceCreate({
  disabled,
  focusCreate,
  onCreate,
  onError,
}: {
  disabled: boolean;
  focusCreate: boolean;
  onCreate: (input: {
    name: string;
    type: "phd_defense" | "tenure";
  }) => Promise<void>;
  onError: (message: string) => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [type, setType] = useState<"phd_defense" | "tenure" | null>(null);
  const [name, setName] = useState("");
  const [customName, setCustomName] = useState(false);
  useEffect(() => {
    if (focusCreate) {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start" });
    }
  }, [focusCreate]);
  return (
    <section
      className="surface-card grid min-w-0 ui-stack"
      aria-labelledby="workspace-create-title"
    >
      <div>
        <h2
          ref={heading}
          tabIndex={-1}
          id="workspace-create-title"
          className="text-xl font-semibold"
        >
          Create an academic workspace
        </h2>
        <p className="muted-text text-sm ui-space-top-sm">
          Choose an academic path for this workspace.
        </p>
      </div>
      <form
        className="grid min-w-0 ui-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const parsed = workspaceInputSchema.safeParse({ name, type });
          if (!parsed.success) {
            onError(
              "Choose a path and enter a workspace name of 1–150 characters.",
            );
            return;
          }
          try {
            await onCreate(parsed.data);
            setType(null);
            setName("");
            setCustomName(false);
          } catch {
            /* Manager reports ambiguous save failures. */
          }
        }}
      >
        <fieldset className="workspace-paths" disabled={disabled}>
          <legend className="sr-only">Academic path</legend>
          {paths.map((path) => {
            const Icon = path.icon;
            return (
              <label
                key={path.type}
                className="workspace-path-card surface-card"
              >
                <input
                  className="sr-only"
                  type="radio"
                  name={`${id}-path`}
                  value={path.type}
                  aria-label={workspaceTypes[path.type]}
                  aria-describedby={`${id}-${path.type}-description ${id}-${path.type}-details ${id}-scope`}
                  checked={type === path.type}
                  onChange={() => {
                    setType(path.type);
                    if (!customName) setName(workspaceTypes[path.type]);
                  }}
                />
                <span className="workspace-path-heading">
                  <Icon size={26} aria-hidden="true" />
                  <span className="text-lg font-semibold">
                    {workspaceTypes[path.type]}
                  </span>
                  <span
                    className="workspace-path-indicator"
                    aria-hidden="true"
                  />
                </span>
                <span id={`${id}-${path.type}-description`} className="text-sm">
                  {path.description}
                </span>
                <span
                  id={`${id}-${path.type}-details`}
                  className="muted-text text-sm"
                >
                  {path.details}
                </span>
              </label>
            );
          })}
        </fieldset>
        {type && (
          <div className="grid ui-grid">
            <div className="form-field">
              <label htmlFor={`${id}-name`}>Workspace name</label>
              <input
                id={`${id}-name`}
                required
                maxLength={150}
                value={name}
                disabled={disabled}
                onChange={(event) => {
                  setName(event.target.value);
                  setCustomName(true);
                }}
              />
            </div>
            <div>
              <button className="button" type="submit" disabled={disabled}>
                {disabled ? "Saving…" : "Create workspace"}
              </button>
            </div>
          </div>
        )}
      </form>
      <p id={`${id}-scope`} className="muted-text text-sm">
        You can create additional workspaces later. Records stay account-wide;
        reuse across workspaces is planned. The workflow areas described above
        are not yet implemented modules.
      </p>
    </section>
  );
}
