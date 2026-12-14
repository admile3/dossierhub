type DesignEnvironment = {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
  VERCEL_BRANCH_URL?: string;
};
/** Server-only decision inputs: no client/public opt-in. Unknown environments fail closed. */
export function designSystemAvailable(
  environment: DesignEnvironment,
  host?: string | null,
) {
  if (environment.VERCEL_ENV === "preview") {
    if (environment.NODE_ENV === "development") return true;
    // Also reject Production/custom aliases of a promoted Preview artifact.
    // Only the platform's generated Preview deployment/branch hosts may serve this page.
    return (
      environment.NODE_ENV === "production" &&
      !!host &&
      [environment.VERCEL_URL, environment.VERCEL_BRANCH_URL].some(
        (allowed) => !!allowed && host.toLowerCase() === allowed.toLowerCase(),
      )
    );
  }
  return (
    environment.NODE_ENV === "development" &&
    (!environment.VERCEL_ENV || environment.VERCEL_ENV === "development")
  );
}
