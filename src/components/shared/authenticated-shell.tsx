"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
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
    label: "Record Library",
    icon: BookOpen,
  },
] as const;

const preferenceKey = "dossierhub.sidebar.collapsed";
const preferenceEvent = "dossierhub:sidebar-preference";
let sessionPreference: boolean | undefined;
function sidebarSnapshot() {
  if (sessionPreference !== undefined) return sessionPreference;
  try {
    return window.localStorage.getItem(preferenceKey) === "true";
  } catch {
    return false;
  }
}
function subscribeSidebar(onChange: () => void) {
  function storageChanged(event: StorageEvent) {
    if (event.key === preferenceKey || event.key === null) {
      sessionPreference = undefined;
      onChange();
    }
  }
  window.addEventListener("storage", storageChanged);
  window.addEventListener(preferenceEvent, onChange);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(preferenceEvent, onChange);
  };
}
function toggleSidebar() {
  sessionPreference = !sidebarSnapshot();
  try {
    window.localStorage.setItem(preferenceKey, String(sessionPreference));
    sessionPreference = undefined;
  } catch {
    /* Keep the control usable when browser storage is unavailable. */
  }
  window.dispatchEvent(new Event(preferenceEvent));
}
const expandedOnServer = () => false;

function Brand() {
  return (
    <Link
      href="/dashboard"
      className="workspace-brand"
      title="DossierHub — Dashboard"
    >
      <GraduationCap aria-hidden="true" size={28} />
      <span className="workspace-label">DossierHub</span>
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
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    sidebarSnapshot,
    expandedOnServer,
  );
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

  function navigation(compact = false) {
    return (
      <>
        <div className="workspace-sidebar-brand">
          <Brand />
        </div>
        <nav aria-label="Main navigation" className="workspace-navigation">
          <div className="workspace-navigation-items">
            {destinations.map(({ id, href, label, icon: Icon }) => (
              <Link
                key={id}
                href={href}
                title={label}
                aria-current={
                  pathname === href || pathname.startsWith(`${href}/`)
                    ? "page"
                    : undefined
                }
                onClick={closeDrawer}
              >
                <Icon aria-hidden="true" size={20} />
                <span className="workspace-label">{label}</span>
              </Link>
            ))}
          </div>
        </nav>
        <div className="workspace-account">
          <SignOut compact={compact} />
        </div>
      </>
    );
  }

  return (
    <div className="academic-shell" data-sidebar-collapsed={collapsed}>
      <a href="#workspace" className="workspace-skip-link">
        Skip to content
      </a>
      <aside
        id="workspace-sidebar"
        className="workspace-sidebar"
        aria-label="Workspace sidebar"
      >
        {navigation(collapsed)}
      </aside>
      <button
        type="button"
        className="workspace-collapse"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        aria-controls="workspace-sidebar"
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        onClick={toggleSidebar}
      >
        <span className="workspace-collapse-face">
          {collapsed ? (
            <ChevronRight aria-hidden="true" size={20} />
          ) : (
            <ChevronLeft aria-hidden="true" size={20} />
          )}
        </span>
      </button>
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
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
