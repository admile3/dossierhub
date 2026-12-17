// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://dossierhub-git-feature-concept-d-redesign-admile3s-projects.vercel.app/login"}
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  services: vi.fn(),
  popup: vi.fn(),
  redirect: vi.fn(),
  result: vi.fn(),
  persistence: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}));
vi.mock("@/lib/firebase/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/firebase/client")>()),
  firebaseServices: mocks.services,
  redirectAuth: mocks.services,
}));
vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  inMemoryPersistence: "memory",
  setPersistence: mocks.persistence,
  signInWithPopup: mocks.popup,
  signInWithRedirect: mocks.redirect,
  getRedirectResult: mocks.result,
  signOut: mocks.signOut,
}));
import { SignIn } from "@/features/auth/sign-in";
import { FirebaseConfigurationError } from "@/lib/firebase/client";
import { authenticationError } from "@/features/auth/errors";

describe("Google sign-in UI", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("isSecureContext", true);
    mocks.services.mockReturnValue({ auth: {} });
    mocks.signOut.mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  it("reports missing configuration without attempting authentication", async () => {
    mocks.services.mockImplementation(() => {
      throw new FirebaseConfigurationError(
        "Sign-in is not configured for this environment.",
      );
    });
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "not configured",
    );
    expect(mocks.popup).not.toHaveBeenCalled();
  });
  it("shows loading then an understandable blocked-popup message", async () => {
    let rejectPopup: (reason: unknown) => void = () => undefined;
    mocks.popup.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectPopup = reject;
        }),
    );
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toBeDisabled();
    await waitFor(() => expect(mocks.popup).toHaveBeenCalled());
    rejectPopup({ code: "auth/popup-blocked" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Allow popups");
    await waitFor(() => expect(screen.getByRole("button")).toBeEnabled());
    expect(mocks.signOut).toHaveBeenCalled();
  });
  it("exchanges a token only with the server, clears client auth, and enters dashboard", async () => {
    mocks.popup.mockResolvedValue({
      user: { getIdToken: async () => "verified-token" },
    });
    const fetcher = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetcher);
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith("/dashboard"),
    );
    expect(mocks.persistence).toHaveBeenCalledWith({}, "memory");
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/session",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ idToken: "verified-token" }),
        credentials: "same-origin",
      }),
    );
    expect(mocks.signOut).toHaveBeenCalled();
  });
  it("shows server errors without entering dashboard", async () => {
    mocks.popup.mockResolvedValue({
      user: { getIdToken: async () => "token" },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Sign-in is temporarily unavailable." }),
      }),
    );
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "temporarily unavailable",
    );
    expect(mocks.replace).not.toHaveBeenCalled();
    expect(mocks.signOut).toHaveBeenCalled();
  });
  it("handles unsupported environments before requesting Firebase", async () => {
    vi.stubGlobal("isSecureContext", false);
    render(<SignIn />);
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "secure connection",
    );
    expect(mocks.services).not.toHaveBeenCalled();
  });
  it.each([
    "auth/popup-closed-by-user",
    "auth/operation-not-supported-in-this-environment",
    "auth/network-request-failed",
    "auth/unauthorized-domain",
    "auth/user-disabled",
    "unknown",
  ])("maps %s without leaking SDK details", (code) => {
    const message = authenticationError({ code, message: "PRIVATE details" });
    expect(message.length).toBeGreaterThan(20);
    expect(message).not.toContain("PRIVATE");
  });
});

describe("mobile Google return", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("isSecureContext", true);
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
    mocks.services.mockReturnValue({ auth: {} });
    mocks.signOut.mockResolvedValue(undefined);
  });
  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it("uses the current tab on iPhone and keeps popup available", async () => {
    mocks.redirect.mockRejectedValue({ code: "auth/network-request-failed" });
    render(<SignIn />);
    fireEvent.click(screen.getByText("Continue with Google"));
    await screen.findByRole("alert");
    expect(mocks.redirect).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("dossierhub.google.return")).toBeNull();
    fireEvent.click(screen.getByText("Use a popup instead"));
    await waitFor(() => expect(mocks.popup).toHaveBeenCalledOnce());
  });
  it("consumes the return once and signs out after server exchange", async () => {
    sessionStorage.setItem("dossierhub.google.return", "1");
    mocks.result.mockResolvedValue({
      user: { getIdToken: async () => "test-token" },
    });
    const exchange = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", exchange);
    render(
      <StrictMode>
        <SignIn />
      </StrictMode>,
    );
    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith("/dashboard"),
    );
    expect(exchange).toHaveBeenCalledOnce();
    expect(mocks.result).toHaveBeenCalledOnce();
    expect(mocks.signOut).toHaveBeenCalledOnce();
  });
  it("allows retry when Google returns without credentials", async () => {
    sessionStorage.setItem("dossierhub.google.return", "1");
    mocks.result.mockResolvedValue(null);
    render(<SignIn />);
    expect(await screen.findByRole("alert")).toHaveTextContent("didn’t finish");
    expect(screen.getByText("Continue with Google")).toBeEnabled();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
