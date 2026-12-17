import {test} from "vitest";
import assert from "node:assert/strict";
import { authorized, summary } from "../src/lib/signup-summary";

test("requires configured bearer token", () => {
  delete process.env.OWNER_WIDGET_KEY;
  assert.equal(authorized("Bearer undefined"), false);
  process.env.OWNER_WIDGET_KEY = "a".repeat(64);
  assert.equal(authorized("Bearer " + "b".repeat(64)), false);
  assert.equal(authorized("Bearer " + "a".repeat(64)), true);
  delete process.env.OWNER_WIDGET_KEY;
});
test("pages, uses Eastern midnight, ignores repeat logins and omits identifiers", async () => {
  const now = new Date("2026-06-01T04:05:00Z");
  const listUsers = async (_size?: number, token?: string) => ({
    users: [{email:"test@example.org", metadata:{
      creationTime: token ? "2026-06-01T04:00:00Z" : "2026-06-01T03:59:59Z",
      lastSignInTime: now.toISOString()
    }}],
    pageToken: token ? undefined : "next"
  });
  assert.deepEqual(await summary({listUsers} as unknown as Parameters<typeof summary>[0],now), {
    total:2,today:1,latest:Date.parse("2026-06-01T04:00:00Z"),asOf:now.getTime(),day:"2026-06-01"
  });
});
