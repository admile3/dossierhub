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

type Definition = {
  name: string;
  description: string;
  type: TrackInput["type"];
  phases: readonly string[];
  milestones?: readonly { phase: string; title: string; description: string }[];
};
function expanded(
  base: Definition,
  groups: readonly (readonly [string, readonly string[]])[],
): Definition {
  return {
    ...base,
    phases: groups.map(([name]) => name),
    milestones: groups.flatMap(([phase, titles]) =>
      titles.map((title) => ({
        phase,
        title,
        description: `${title} Adapt this suggestion to your goals and applicable institutional requirements.`,
      })),
    ),
  };
}
const versionTwo = {
  phd_completion: expanded(versionOne.phd_completion, [
    [
      "Coursework",
      [
        "Complete required coursework",
        "Meet program academic-standing requirements",
      ],
    ],
    [
      "Candidacy",
      [
        "Complete qualifying examinations",
        "Submit dissertation or research proposal",
        "Obtain proposal approval",
      ],
    ],
    [
      "Research",
      [
        "Complete research plan",
        "Conduct research or data collection",
        "Analyze findings",
      ],
    ],
    [
      "Dissertation",
      [
        "Prepare dissertation chapters",
        "Complete dissertation revisions",
        "Submit dissertation for committee review",
      ],
    ],
    [
      "Defense and Completion",
      [
        "Schedule dissertation defense",
        "Complete dissertation defense",
        "Submit final approved dissertation",
        "Complete graduation requirements",
      ],
    ],
  ]),
  tenure: expanded(versionOne.tenure, [
    [
      "Research and Scholarship",
      [
        "Document scholarly publications",
        "Record conference presentations",
        "Document research grants and funding",
        "Compile research impact and contributions",
      ],
    ],
    [
      "Teaching",
      [
        "Document courses taught",
        "Compile student and peer teaching evaluations",
        "Document curriculum development",
        "Prepare teaching philosophy statement",
      ],
    ],
    [
      "Service",
      [
        "Document departmental service",
        "Record university committee participation",
        "Document professional and community service",
      ],
    ],
    [
      "Professional Development",
      [
        "Record professional-development activities",
        "Document mentoring and advising",
        "Compile professional achievements",
      ],
    ],
    [
      "Institutional Review",
      [
        "Review institutional tenure requirements",
        "Assemble tenure dossier",
        "Submit tenure review materials",
        "Record institutional review decision",
      ],
    ],
  ]),
  academic_promotion: expanded(versionOne.academic_promotion, [
    [
      "Research Contributions",
      [
        "Compile scholarly publications",
        "Document research impact",
        "Record grants and funded projects",
      ],
    ],
    [
      "Teaching Accomplishments",
      [
        "Document teaching experience",
        "Compile teaching evaluations",
        "Document curriculum contributions",
      ],
    ],
    [
      "Service and Leadership",
      [
        "Record departmental and institutional service",
        "Document leadership responsibilities",
        "Compile professional service activities",
      ],
    ],
    [
      "Promotion Portfolio",
      [
        "Review promotion criteria",
        "Assemble promotion dossier",
        "Obtain required supporting materials",
      ],
    ],
    [
      "Institutional Review",
      ["Submit promotion materials", "Record review outcome"],
    ],
  ]),
  blank: expanded(versionOne.blank, []),
};
/** Immutable v1 remains readable/retryable; new UI creations use v2 only. */
export const CURRENT_TRACK_TEMPLATE_VERSION = 2 as const;
export const academicTrackTemplateVersions: Record<
  1 | 2,
  Record<TrackTemplateIdentity["id"], Definition>
> = { 1: versionOne, 2: versionTwo };
export const academicTrackTemplates =
  academicTrackTemplateVersions[CURRENT_TRACK_TEMPLATE_VERSION];
export function templateMilestoneCount(identity: TrackTemplateIdentity) {
  const template = academicTrackTemplateVersions[identity.version][identity.id];
  return template.milestones?.length ?? template.phases.length;
}
export function instantiateTrackTemplate(
  identity: TrackTemplateIdentity,
  fields: Omit<TrackInput, "phases" | "milestones">,
  newId: () => string,
): TrackInput {
  const selected = trackTemplateSchema.parse(identity),
    template = academicTrackTemplateVersions[selected.version][selected.id];
  const phases = template.phases.map((name) => ({ id: newId(), name }));
  const suggestions =
    template.milestones ??
    template.phases.map((phase) => ({
      phase,
      title: phase,
      description:
        "Suggested starting point. Customize to your goals and your institution's requirements.",
    }));
  return trackInputSchema.parse({
    ...fields,
    phases,
    milestones: suggestions.map((item) => ({
      id: newId(),
      title: item.title,
      description: item.description,
      phaseId: phases.find((phase) => phase.name === item.phase)!.id,
    })),
  });
}
