"use client";
import { useLocalToday } from "./use-local-today";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import { dashboardSectionIds } from "./sections";

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("campus-change", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("campus-change", update);
  };
}
function CampusHeader({ id, name }: { id?: string; name?: string }) {
  const key = "dossierhub:campus:" + id;
  const [override, setUK] = useState<boolean | null>(null);
  const saved = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return id && localStorage.getItem(key) === "uk";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const uk = override ?? saved;
  const [temporary, setTemporary] = useState(false);
  const today = useLocalToday();
  return (
    <>
      <div className="campus-heading">
        <time dateTime={today || undefined}>
          {today &&
            new Date(today + "T12:00:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
        </time>
        {id && (
          <details className="campus-settings">
            <summary>Campus appearance</summary>
            <label>
              Campus theme on this device{" "}
              <select
                value={uk ? "uk" : "plain"}
                onChange={(e) => {
                  const value = e.target.value;
                  setUK(value === "uk");
                  try {
                    localStorage.setItem(key, value);
                    setUK(null);
                    window.dispatchEvent(new Event("campus-change"));
                    setTemporary(false);
                  } catch {
                    setTemporary(true);
                  }
                }}
              >
                <option value="plain">No photograph</option>
                <option value="uk">University of Kentucky</option>
              </select>
            </label>
            {temporary && (
              <span role="status">Theme cannot be saved on this device.</span>
            )}
          </details>
        )}
      </div>
      <div className="campus-cover" data-photo={!!uk}>
        {uk && <p>{name}</p>}
        <h1>
          {uk ? "University of Kentucky" : name || "Your Academic Workspace"}
        </h1>
        <Link href="/library" prefetch={false}>
          Open Record Library
        </Link>
      </div>
    </>
  );
}
export function WelcomeActions({
  displayName,
}: {
  displayName: string | null;
}) {
  const selected = useAcademicWorkspaces()?.selected;
  return (
    <section
      id={dashboardSectionIds.welcome}
      aria-label="Welcome and quick actions"
    >
      {!selected && displayName && <span>Welcome, {displayName}</span>}
      <CampusHeader
        key={selected?.id}
        id={selected?.id}
        name={selected?.name}
      />
    </section>
  );
}
