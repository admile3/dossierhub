import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { validateAttachmentBytes } from "@/lib/files/validate";
import {
  uploadAttachmentSchema,
  renameAttachmentSchema,
  MAX_ATTACHMENT_BYTES,
} from "@/schemas/attachment";
const pdf = Buffer.from(
  "%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n",
);
describe("attachment validation", () => {
  it("accepts a real PDF signature", async () =>
    expect(await validateAttachmentBytes(pdf, "paper.pdf", pdf.length)).toBe(
      "application/pdf",
    ));
  it.each(["docx", "pptx", "png", "jpeg"])(
    "identifies %s from bytes",
    async (ext) => {
      const bytes = readFileSync(
        new URL(`./fixtures/evidence.${ext}`, import.meta.url),
      );
      expect(
        await validateAttachmentBytes(bytes, `evidence.${ext}`, bytes.length),
      ).toBeTruthy();
    },
  );
  it("accepts JPEG's jpg extension alias", async () => {
    const bytes = readFileSync(
      new URL("./fixtures/evidence.jpeg", import.meta.url),
    );
    expect(
      await validateAttachmentBytes(bytes, "photo.jpg", bytes.length),
    ).toBe("image/jpeg");
  });
  it.each([
    "payload.exe",
    "paper.html",
    "paper.pdf.exe",
    "../paper.pdf",
    ".pdf",
    "bad\n.pdf",
  ])("rejects unsupported/unsafe names %s", (filename) =>
    expect(
      uploadAttachmentSchema.safeParse({ filename, size: 10 }).success,
    ).toBe(false),
  );
  it.each([0, -1, MAX_ATTACHMENT_BYTES + 1, 1.5])(
    "rejects invalid declared size %s",
    (size) =>
      expect(
        uploadAttachmentSchema.safeParse({ filename: "paper.pdf", size })
          .success,
      ).toBe(false),
  );
  it("bounds the exact size and rejects client ownership/path properties", () => {
    expect(
      uploadAttachmentSchema.safeParse({
        filename: "paper.pdf",
        size: MAX_ATTACHMENT_BYTES,
      }).success,
    ).toBe(true);
    expect(
      uploadAttachmentSchema.safeParse({
        filename: "paper.pdf",
        size: 10,
        uid: "victim",
      }).success,
    ).toBe(false);
    expect(
      uploadAttachmentSchema.safeParse({
        filename: "paper.pdf",
        size: 10,
        storagePath: "elsewhere",
      }).success,
    ).toBe(false);
  });
  it("rejects renamed binaries and extension mismatches", async () => {
    await expect(
      validateAttachmentBytes(
        Buffer.from("<script>alert(1)</script>"),
        "paper.pdf",
        25,
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      validateAttachmentBytes(pdf, "photo.png", pdf.length),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("rejects actual oversize bytes and mismatched declared lengths", async () => {
    await expect(
      validateAttachmentBytes(
        Buffer.alloc(MAX_ATTACHMENT_BYTES + 1),
        "paper.pdf",
        10,
      ),
    ).rejects.toMatchObject({ status: 413 });
    await expect(
      validateAttachmentBytes(pdf, "paper.pdf", pdf.length + 1),
    ).rejects.toMatchObject({ status: 400 });
  });
  it("validates rename fields and refuses path, UID and immutable edits", () => {
    expect(renameAttachmentSchema.parse({ displayName: " New name " })).toEqual(
      { displayName: "New name" },
    );
    for (const input of [
      { displayName: "" },
      { displayName: "../other" },
      { displayName: "Name", storagePath: "bad" },
      { displayName: "Name", ownerUid: "victim" },
    ])
      expect(renameAttachmentSchema.safeParse(input).success).toBe(false);
  });
});
