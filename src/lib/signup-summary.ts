import { timingSafeEqual } from "node:crypto";
import type { Auth } from "firebase-admin/auth";

export function authorized(header: string | null) {
  const key = process.env.OWNER_WIDGET_KEY;
  if (!key || !/^[A-Za-z0-9_-]{43,128}$/.test(key)) return false;
  const expected = Buffer.from("Bearer " + key);
  const provided = Buffer.from(header || "");
  return provided.length === expected.length && timingSafeEqual(expected, provided);
}

export async function summary(auth: Pick<Auth, "listUsers">, now = new Date()) {
  const calendar = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const day = calendar.format(now);
  let total = 0, today = 0, latest = 0;
  let token: string | undefined;
  do {
    const page = await auth.listUsers(1000, token);
    for (const user of page.users) {
      const time = Date.parse(user.metadata.creationTime);
      if (!Number.isFinite(time)) throw new Error("Missing creation time");
      total++;
      if (calendar.format(time) === day) today++;
      latest = Math.max(latest, time);
    }
    token = page.pageToken;
  } while (token);
  return { total, today, latest: latest || null, asOf: now.getTime(), day };
}
