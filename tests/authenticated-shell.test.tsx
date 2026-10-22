import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
import { AppShell } from "@/components/shared/app-shell";

const navigation = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

vi.mock("@/features/auth/sign-out", () => ({
  SignOut: () => <button>Sign out</button>,
}));

describe("authenticated workspace navigation", () => {
  it.each([
    "dashboard",
    "search",
    "calendar",
    "requirements",
    "library",
  ] as const)(
    "marks only %s active and keeps both destinations and sign-out available",
    (activePage) => {
      navigation.pathname = `/${activePage}`;
      const html = renderToStaticMarkup(
        <AuthenticatedShell>
          <h1>Workspace content</h1>
        </AuthenticatedShell>,
      );
      expect(html).toContain('aria-label="Main navigation"');
      expect(html).toContain('href="/dashboard"');
      expect(html).toContain('href="/library"');
      expect(html).toContain('href="/search"');
      expect(html).toContain('href="/calendar"');
      expect(html).toContain('href="/requirements"');
      expect(html.match(/aria-current="page"/g)).toHaveLength(2);
      expect(html).toMatch(
        new RegExp(
          `<a(?=[^>]*href="/${activePage}")(?=[^>]*aria-current="page")[^>]*>`,
        ),
      );
      expect(html).toContain("Sign out");
      expect(html).toContain('aria-haspopup="dialog"');
      expect(html).toContain('aria-controls="workspace-drawer"');
      expect(html).toContain('aria-label="Close navigation"');
      expect(html).not.toContain("<details");
      expect(html).toContain('aria-label="Collapse sidebar"');
      expect(html).toContain('title="Record Library"');
      expect(html).toContain('href="#workspace"');
      expect(html).toContain('id="workspace" tabindex="-1"');
      expect(html).not.toContain("Foundation preview");
    },
  );
  it("keeps private workspace navigation out of the public shell", () => {
    const html = renderToStaticMarkup(<AppShell>Public content</AppShell>);
    expect(html).not.toContain('href="/library"');
    expect(html).not.toContain('href="/search"');
    expect(html).not.toContain("Sign out");
  });
});
