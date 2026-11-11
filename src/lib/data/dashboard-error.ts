/** Safe public diagnostics: never return provider messages, query URLs or data. */
export function dashboardReadFailure(error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code).toLowerCase()
      : "";
  if (
    ["9", "failed-precondition", "firestore/failed-precondition"].includes(code)
  )
    return "index" as const;
  if (
    [
      "7",
      "16",
      "permission-denied",
      "unauthenticated",
      "firestore/permission-denied",
    ].includes(code)
  )
    return "permission" as const;
  return "retrieval" as const;
}
export type DashboardReadFailure = ReturnType<typeof dashboardReadFailure>;
export function dashboardFailureMessage(failure: DashboardReadFailure) {
  if (failure === "index")
    return "Required query index is not ready. Contact the project owner.";
  if (failure === "permission")
    return "Access could not be verified. Sign in again or contact the project owner.";
  return "Retrieval failed. Revisit Dashboard to retry.";
}
