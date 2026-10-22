"use client";

import Link from "next/link";
import { WorkspaceSwitcher } from "@/features/workspaces/workspace-switcher";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { AppearanceControl } from "@/features/appearance/appearance-control";
import { keepDialogFocus } from "./dialog-focus";
import { SignOut } from "@/features/auth/sign-out";

import { destinations } from "./navigation";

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

type ShellDemonstration = {
  pathname: string;
  onNavigate: (href: string) => void;
  workspaceControl: React.ReactNode;
  onSignOut: () => void;
};
function Brand({ demonstration }: { demonstration?: ShellDemonstration }) {
  return (
    <Link
      href={demonstration ? "#workspace" : "/dashboard"}
      prefetch={demonstration ? false : undefined}
      onClick={
        demonstration
          ? (event) => {
              event.preventDefault();
              demonstration.onNavigate("/dashboard");
            }
          : undefined
      }
      className="workspace-brand"
      title="DossierHub — Dashboard"
    >
      <GraduationCap aria-hidden="true" size={28} />
      <span className="workspace-label">DossierHub</span>
    </Link>
  );
}

/** Application usage is session-verified by its layout. The isolated UI kit supplies local demo actions only. */
export function AuthenticatedShell({
  children,
  demonstration,
}: {
  demonstration?: ShellDemonstration;
  children: React.ReactNode;
}) {
  const actualPathname = usePathname();
  const pathname = demonstration?.pathname ?? actualPathname;
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    sidebarSnapshot,
    expandedOnServer,
  );
  const drawer = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const restoreMenuFocus = useRef(true);
  function closeDrawer() {
    restoreMenuFocus.current = true;
    drawer.current?.close();
  }
  function closeForNavigation() {
    restoreMenuFocus.current = false;
    drawer.current?.close();
  }
  useEffect(() => {
    restoreMenuFocus.current = false;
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

  function navigation(sidebar = false) {
    return (
      <>
        <div className="workspace-sidebar-brand">
          <Brand demonstration={demonstration} />
        </div>
        {demonstration ? (
          demonstration.workspaceControl
        ) : (
          <WorkspaceSwitcher
            sidebar={sidebar}
            onNavigate={closeForNavigation}
          />
        )}
        <nav aria-label="Main navigation" className="workspace-navigation">
          <div className="workspace-navigation-items">
            {destinations.map(({ id, href, label, icon: Icon }) => (
              <Link
                key={id}
                href={demonstration ? "#workspace" : href}
                prefetch={demonstration ? false : undefined}
                title={label}
                aria-current={
                  pathname === href || pathname.startsWith(`${href}/`)
                    ? "page"
                    : undefined
                }
                onClick={(event) => {
                  if (demonstration) {
                    event.preventDefault();
                    demonstration.onNavigate(href);
                  }
                  closeForNavigation();
                }}
              >
                <Icon aria-hidden="true" size={20} />
                <span className="workspace-label">{label}</span>
              </Link>
            ))}
          </div>
        </nav>
        <div className="workspace-account">
          <AppearanceControl sidebar={sidebar} />
          {demonstration ? (
            <button
              type="button"
              className="button"
              title="Sample sign out"
              onClick={demonstration.onSignOut}
            >
              <LogOut size={20} aria-hidden="true" />
              <span className={sidebar ? "workspace-label" : undefined}>
                Sample sign out
              </span>
            </button>
          ) : (
            <SignOut sidebar={sidebar} />
          )}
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
        {navigation(true)}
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
        <Brand demonstration={demonstration} />
        <button
          ref={menuButton}
          type="button"
          className="workspace-icon-button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-controls="workspace-drawer"
          onClick={() => {
            restoreMenuFocus.current = true;
            drawer.current?.showModal();
          }}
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
          if (
            restoreMenuFocus.current &&
            menuButton.current?.offsetParent !== null
          )
            menuButton.current?.focus();
        }}
        onKeyDown={keepDialogFocus}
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
