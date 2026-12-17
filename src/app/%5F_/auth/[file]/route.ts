// Serve only Google's Firebase browser helpers on this origin. OAuth parameters
// belong to the browser script. Never forward them, cookies or app headers.
const files = new Set([
  "handler",
  "handler.js",
  "iframe",
  "iframe.js",
  "experiments.js",
]);
export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
) {
  const { file } = await context.params;
  if (!files.has(file)) return new Response(null, { status: 404 });
  const script = file.endsWith(".js");
  try {
    const asset = await fetch(
      "https://dossierhub-6a2e3.firebaseapp.com/__/auth/" + file,
      {
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      },
    );
    const type = asset.headers.get("content-type") || "";
    if (
      !asset.ok ||
      !(script ? /^(application|text)\/javascript\b/i : /^text\/html\b/i).test(
        type,
      )
    )
      throw new Error("Unexpected helper");
    return new Response(asset.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(
      "Google sign-in is unavailable. Go back and try again.",
      { status: 502 },
    );
  }
}
