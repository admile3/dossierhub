/** Local attestation is not proof of IAM or that a backend never serves Production. */
export type Target = {
  projectId: string;
  projectNumber: string;
  databaseId: string;
  environment: "preview" | "development";
  accountUids: string[];
  readTime?: string;
};
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function assertNonproductionProject(project: string) {
  if (
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
    project === "dossierhub-6a2e3" ||
    /(^|[-])(prod|production)([-]|$)/i.test(project)
  )
    throw Error("target_project_refused");
}
export function validateTarget(
  input: unknown,
  project: string,
  confirmation: string,
): Target {
  if (
    !object(input) ||
    input.version !== 1 ||
    input.readOnlyPrincipalVerified !== true ||
    input.nonProductionReviewed !== true
  )
    throw Error("target_attestation_required");
  const {
    projectId,
    projectNumber,
    databaseId,
    environment,
    accountUids,
    readTime,
  } = input;
  if (projectId !== project) throw Error("target_project_refused");
  assertNonproductionProject(project);
  if (environment !== "preview" && environment !== "development")
    throw Error("nonproduction_required");
  if (
    typeof projectNumber !== "string" ||
    !/^\d{6,20}$/.test(projectNumber) ||
    typeof databaseId !== "string" ||
    !/^(\(default\)|[a-z][a-z0-9-]{2,62})$/.test(databaseId)
  )
    throw Error("target_identity_invalid");
  if (
    !Array.isArray(accountUids) ||
    !accountUids.length ||
    accountUids.length > 10 ||
    new Set(accountUids).size !== accountUids.length ||
    accountUids.some(
      (uid) => typeof uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uid),
    )
  )
    throw Error("explicit_accounts_required");
  if (
    readTime !== undefined &&
    (typeof readTime !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(readTime) ||
      !Number.isFinite(Date.parse(readTime)))
  )
    throw Error("invalid_read_time");
  if (confirmation !== `READ_ONLY:${project}:${databaseId}`)
    throw Error("explicit_confirmation_required");
  return {
    projectId: project,
    projectNumber,
    databaseId,
    environment,
    accountUids: [...accountUids].sort(),
    ...(readTime ? { readTime } : {}),
  };
}
export function verifyProject(target: Target, metadata: unknown) {
  assertNonproductionProject(target.projectId);
  if (
    !object(metadata) ||
    metadata.projectId !== target.projectId ||
    metadata.name !== `projects/${target.projectNumber}` ||
    metadata.state !== "ACTIVE" ||
    !object(metadata.labels) ||
    metadata.labels["dossierhub-environment"] !== target.environment
  )
    throw Error("remote_project_verification_failed");
}
