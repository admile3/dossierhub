import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "sample-preview.vercel.app" }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Error("NOT_FOUND");
  },
}));
vi.mock("@/features/design-system/design-system", () => ({
  DesignSystem: () => <div>Isolated sample UI kit</div>,
}));
import { designSystemAvailable } from "@/lib/config/design-system";
import Page from "@/app/(design-preview)/dev/design-system/page";
afterEach(() => vi.unstubAllEnvs());
it.each([
  [{ NODE_ENV: "production", VERCEL_ENV: "production" }, false],
  [{ NODE_ENV: "production" }, false],
  [{ NODE_ENV: "development", VERCEL_ENV: "production" }, false],
  [
    {
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "sample-preview.vercel.app",
    },
    true,
  ],
  [{ NODE_ENV: "development" }, true],
  [{ NODE_ENV: "development", VERCEL_ENV: "development" }, true],
  [{ NODE_ENV: "development", VERCEL_ENV: "unexpected" }, false],
  [{ NODE_ENV: "test" }, false],
  [{}, false],
])("fails closed for environment %j", (environment, expected) =>
  expect(designSystemAvailable(environment, "sample-preview.vercel.app")).toBe(
    expected,
  ),
);
it("rejects direct Production URL rendering, even with a public opt-in flag", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_DESIGN_SYSTEM", "true");
  await expect(Page()).rejects.toThrow("NOT_FOUND");
});
it("renders Preview without any Firebase configuration, session or workspace provider", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("FIREBASE_ADMIN_PRIVATE_KEY", "");
  vi.stubEnv("FIREBASE_ADMIN_PROJECT_ID", "");
  vi.stubEnv("VERCEL_URL", "sample-preview.vercel.app");
  expect(renderToStaticMarkup(await Page())).toContain(
    "Isolated sample UI kit",
  );
});

it("rejects Production and custom aliases even when a Preview artifact is promoted", () => {
  const env = {
    NODE_ENV: "production",
    VERCEL_ENV: "preview",
    VERCEL_URL: "sample-preview.vercel.app",
    VERCEL_BRANCH_URL: "sample-branch.vercel.app",
  };
  expect(designSystemAvailable(env, "sample-branch.vercel.app")).toBe(true);
  expect(designSystemAvailable(env, "dossierhub.vercel.app")).toBe(false);
  expect(designSystemAvailable(env, "custom-production.example")).toBe(false);
  expect(designSystemAvailable(env, null)).toBe(false);
  expect(
    designSystemAvailable(
      { NODE_ENV: "production", VERCEL_ENV: "preview" },
      "sample-preview.vercel.app",
    ),
  ).toBe(false);
});
