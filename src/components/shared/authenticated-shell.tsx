"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  BookOpen,
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  Menu,
  X,
} from "lucide-react";
import { SignOut } from "@/features/auth/sign-out";

// Stable IDs and a separate navigation model leave room for future groups/reordering.
const destinations = [
  {
    id: "dashboard",
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "library",
    href: "/library",
    label: "Academic Record Library",
    icon: BookOpen,
  },
] as const;

function Brand() {
  return (
    <Link href="/dashboard" className="workspace-brand">
      <GraduationCap aria-hidden="true" size={28} />
      <span>DossierHub</span>
    </Link>
  );
}

/** Mounted by the shared layout only after session and active-account verification. */
export function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  function closeDrawer() {
    drawer.current?.close();
  }
  useEffect(() => {
    drawer.current?.close();
  }, [pathname]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function navigation() {
    return (
      <>
        <div className="workspace-sidebar-brand">
          <Brand />
        </div>
        <nav aria-label="Main navigation" className="workspace-navigation">
          <details open className="workspace-navigation-group">
            <summary>
              Workspace <ChevronDown aria-hidden="true" size={16} />
            </summary>
            <div className="workspace-navigation-items">
              {destinations.map(({ id, href, label, icon: Icon }) => (
                <Link
                  key={id}
                  href={href}
                  aria-current={
                    pathname === href || pathname.startsWith(`${href}/`)
                      ? "page"
                      : undefined
                  }
                  onClick={closeDrawer}
                >
                  <Icon aria-hidden="true" size={20} />
                  <span>{label}</span>
                </Link>
              ))}
            </div>
          </details>
        </nav>
        <div className="workspace-account">
          <SignOut />
        </div>
      </>
    );
  }

  return (
    <div className="academic-shell">
      <a href="#workspace" className="workspace-skip-link">
        Skip to content
      </a>
      <aside className="workspace-sidebar" aria-label="Workspace sidebar">
        {navigation()}
      </aside>
      <header className="workspace-mobile-header">
        <Brand />
        <button
          ref={menuButton}
          type="button"
          className="workspace-icon-button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-controls="workspace-drawer"
          onClick={() => drawer.current?.showModal()}
        >
          <Menu aria-hidden="true" size={24} />
        </button>
      </header>
      <dialog
        id="workspace-drawer"
        ref={drawer}
        className="workspace-drawer"
        aria-label="Workspace navigation"
        onClose={() => {
          if (menuButton.current?.offsetParent !== null)
            menuButton.current?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const controls = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((element) => element.getClientRects().length > 0);
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX > bounds.right ||
              event.clientY > bounds.bottom ||
              event.clientX < bounds.left ||
              event.clientY < bounds.top
            )
              closeDrawer();
          }
        }}
      >
        <button
          type="button"
          className="workspace-icon-button workspace-drawer-close"
          aria-label="Close navigation"
          onClick={closeDrawer}
        >
          <X aria-hidden="true" size={24} />
        </button>
        {navigation()}
      </dialog>
      <div className="workspace-body">
        <main id="workspace" tabIndex={-1} className="workspace-content">
          {children}
        </main>
        <footer className="workspace-footer">
          DossierHub — Built for Academics
        </footer>
      </div>
    </div>
  );
}
