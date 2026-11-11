// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  uploadEvidence,
  type UploadAttempt,
} from "@/features/attachments/upload-files";
afterEach(() => vi.unstubAllGlobals());
const response = (value: unknown, ok = true) => ({
  ok,
  json: async () => value,
});
it("recognizes ready metadata after a lost completion response without reserving or transferring again", async () => {
  const file = new File(["pdf"], "paper.pdf"),
    attempts = new Map<File, UploadAttempt>();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      response({
        id: "a".repeat(32),
        upload: { fields: {}, url: "http://upload" },
      }),
    )
    .mockResolvedValueOnce(response({}))
    .mockRejectedValueOnce(Error("lost response"))
    .mockResolvedValueOnce(response({ state: "ready" }));
  vi.stubGlobal("fetch", fetcher);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).failures,
  ).toHaveLength(1);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).uploaded,
  ).toEqual([file]);
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(fetcher.mock.calls[3][1].method).toBe("GET");
});
it("retries a transfer using the same reservation and grant", async () => {
  const file = new File(["pdf"], "paper.pdf"),
    attempts = new Map<File, UploadAttempt>();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      response({
        id: "a".repeat(32),
        upload: { fields: {}, url: "http://upload" },
      }),
    )
    .mockResolvedValueOnce(response({}, false))
    .mockResolvedValueOnce(response({ state: "pending" }))
    .mockResolvedValueOnce(response({}))
    .mockResolvedValueOnce(response({}));
  vi.stubGlobal("fetch", fetcher);
  await uploadEvidence("record", [file], vi.fn(), attempts);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).uploaded,
  ).toEqual([file]);
  expect(
    fetcher.mock.calls.filter(([url]) => url.endsWith("/attachments")),
  ).toHaveLength(1);
  expect(fetcher.mock.calls[3][1].credentials).toBe("omit");
});
it("fails closed on an unknown reservation and never repeats it automatically", async () => {
  const file = new File(["pdf"], "paper.pdf"),
    attempts = new Map<File, UploadAttempt>();
  const fetcher = vi.fn().mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  await uploadEvidence("record", [file], vi.fn(), attempts);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).failures[0]
      .message,
  ).toContain("automatic reservation retry is blocked");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("does not transfer again after terminal lifecycle failure and retains a useful recovery message", async () => {
  const file = new File(["pdf"], "paper.pdf"),
    attempts = new Map<File, UploadAttempt>([
      [file, { id: "a".repeat(32), transferred: true }],
    ]);
  const fetcher = vi.fn().mockResolvedValue(response({ state: "failed" }));
  vi.stubGlobal("fetch", fetcher);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).failures[0]
      .message,
  ).toContain("deletion/recovery");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects a malformed reservation response and blocks blind replacement reservations", async () => {
  const file = new File(["pdf"], "paper.pdf"),
    attempts = new Map<File, UploadAttempt>();
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      response({ id: "invalid", upload: { fields: {}, url: "http://upload" } }),
    );
  vi.stubGlobal("fetch", fetcher);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).failures,
  ).toHaveLength(1);
  expect(
    (await uploadEvidence("record", [file], vi.fn(), attempts)).failures[0]
      .message,
  ).toContain("automatic reservation retry is blocked");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
