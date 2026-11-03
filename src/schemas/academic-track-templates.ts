import {
  trackInputSchema,
  trackTemplateSchema,
  type TrackInput,
  type TrackTemplateIdentity,
} from "./academic-track";

/** Versioned code definitions, not institutional standards or editable shared documents. */
const versionOne = {
  phd_completion: {
    name: "PhD Completion",
    description: "Organize your doctoral pathway, from coursework to defense.",
    type: "phd_completion",
    phases: [
      "Coursework",
      "Candidacy",
      "Research",
      "Dissertation",
      "Defense and completion",
    ],
  },
  tenure: {
    name: "Tenure Track",
    description:
      "Plan your academic contributions and tenure review preparation.",
    type: "tenure",
    phases: [
      "Research and scholarship",
      "Teaching",
      "Service",
      "Professional development",
      "Institutional review",
    ],
  },
  academic_promotion: {
    name: "Academic Promotion",
    description: "Prepare for your next academic rank and promotion review.",
    type: "promotion",
    phases: [
      "Research contributions",
      "Teaching accomplishments",
      "Service and leadership",
      "Promotion portfolio",
      "Institutional review",
    ],
  },
  blank: {
    name: "Start Blank",
    description: "Create a fully customizable track from scratch.",
    type: "custom",
    phases: [],
  },
} as const;
/** Retain immutable older definitions when adding future versions. */
export const academicTrackTemplateVersions = { 1: versionOne } as const;
export const academicTrackTemplates = academicTrackTemplateVersions[1];
export function instantiateTrackTemplate(
  identity: TrackTemplateIdentity,
  fields: Omit<TrackInput, "phases" | "milestones">,
  newId: () => string,
): TrackInput {
  const selected = trackTemplateSchema.parse(identity);
  const template = academicTrackTemplateVersions[selected.version][selected.id];
  const phases = template.phases.map((name) => ({ id: newId(), name }));
  return trackInputSchema.parse({
    ...fields,
    phases,
    milestones: phases.map((phase) => ({
      id: newId(),
      title: phase.name,
      phaseId: phase.id,
      description:
        "Suggested starting point. Customize to your goals and your institution's requirements.",
    })),
  });
}
