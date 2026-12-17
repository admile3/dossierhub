// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Home from "@/app/page";
import LoginPage from "@/app/login/page";

vi.mock("@/lib/auth/session", () => ({ currentSession: async () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));

afterEach(cleanup);

it("links the landing page to sign-in and keeps the return path available", async () => {
  const view = render(<Home />);
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/login",
  );
  view.rerender(await LoginPage());
  expect(screen.getByRole("link", { name: "DossierHub" })).toHaveAttribute(
    "href",
    "/",
  );
  expect(
    screen.getByRole("button", { name: "Continue with Google" }),
  ).toBeEnabled();
});
