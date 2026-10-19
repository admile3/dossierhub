import "server-only";

export function isSameOrigin(request: Request): boolean {
  const configured = process.env.AUTH_ORIGIN;
  if (process.env.NODE_ENV === "production" && !configured) return false;
  try {
    const expected = new URL(configured ?? request.url);
    if (process.env.NODE_ENV === "production" && expected.protocol !== "https:")
      return false;
    const site = request.headers.get("sec-fetch-site");
    return (
      request.headers.get("origin") === expected.origin &&
      (!site || site === "same-origin")
    );
  } catch {
    return false;
  }
}
