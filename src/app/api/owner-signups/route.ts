import { adminServices } from "@/lib/firebase/admin";
import { authorized, summary } from "@/lib/signup-summary";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return new Response(null, { status: 401, headers });
  }
  try {
    return Response.json(await summary(adminServices().auth), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
