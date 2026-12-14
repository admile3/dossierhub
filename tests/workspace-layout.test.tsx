import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/data/workspace-scope", () => ({
  selectedWorkspaceId: async () => null,
}));
vi.mock("@/features/workspaces/workspace-content", () => ({
  WorkspaceContent: ({ children }: { children: React.ReactNode }) => children,
}));
const mocks = vi.hoisted(() => ({ guard: vi.fn(), profile: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: mocks.guard }));
vi.mock("@/lib/data/user-profile", () => ({
  ownProfile: mocks.profile,
  AccountUnavailableError: class extends Error {},
}));
vi.mock("@/components/shared/authenticated-shell", () => ({
  AuthenticatedShell: ({ children }: { children: React.ReactNode }) => (
    <div data-authenticated-shell>{children}</div>
  ),
}));
vi.mock("@/features/auth/sign-out", () => ({
  SignOut: () => <button>Sign out</button>,
}));
import WorkspaceLayout from "@/app/(workspace)/layout";
import { AccountUnavailableError } from "@/lib/data/user-profile";
import { LibraryLoading } from "@/features/library/library-loading";

describe("shared authenticated layout", () => {
  beforeEach(() => vi.resetAllMocks());
  it("does not expose shell or children before session verification", async () => {
    mocks.guard.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(
      WorkspaceLayout({ children: "Private content" }),
    ).rejects.toThrow("REDIRECT:/login");
    expect(mocks.profile).not.toHaveBeenCalled();
  });
  it("checks the active account before showing the shared shell", async () => {
    const identity = { uid: "owner" };
    mocks.guard.mockResolvedValue(identity);
    mocks.profile.mockResolvedValue({ displayName: "Scholar" });
    const html = renderToStaticMarkup(
      await WorkspaceLayout({ children: "Private content" }),
    );
    expect(mocks.profile).toHaveBeenCalledWith(identity);
    expect(html).toContain("data-authenticated-shell");
    expect(html).toContain("Private content");
  });
  it("withholds navigation and private children from inactive accounts", async () => {
    mocks.profile.mockRejectedValue(new AccountUnavailableError());
    const html = renderToStaticMarkup(
      await WorkspaceLayout({ children: "Private content" }),
    );
    expect(html).toContain("Account unavailable");
    expect(html).toContain("Sign out");
    expect(html).not.toContain("Private content");
    expect(html).not.toContain("data-authenticated-shell");
  });
  it("propagates operational failures rather than rendering protected content", async () => {
    mocks.profile.mockRejectedValue(new Error("Firestore unavailable"));
    await expect(
      WorkspaceLayout({ children: "Private content" }),
    ).rejects.toThrow("Firestore unavailable");
  });
  it("keeps the record loading placeholder local, announced, and noninteractive", () => {
    const html = renderToStaticMarkup(<LibraryLoading />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('role="status"');
    expect(html.match(/surface-card/g)).toHaveLength(4);
    expect(html).not.toContain("<main");
    expect(html).toContain('disabled=""');
  });
});
