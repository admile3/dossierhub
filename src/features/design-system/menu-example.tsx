"use client";
import { useRef, useState } from "react";
import { Eye, Copy, Trash2, MoreHorizontal } from "lucide-react";
import { ActionMore } from "@/components/shared/action-more";
import { Badge } from "@/components/shared/visual";
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Development/Preview-only comparison. No requests or persistent sample actions. */
export function MenuExample() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [message, setMessage] = useState("No sample action selected.");
  const [panel, setPanel] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const handoff = useRef(false);
  function view() {
    handoff.current = true;
    setMessage("View sample selected. Details opened locally.");
    setPanel(true);
  }
  function candidate(label: string) {
    return (
      <DropdownMenu
        modal={false}
        onOpenChange={(open) => {
          if (open) handoff.current = false;
        }}
      >
        <DropdownMenuTrigger
          className="button button-secondary"
          aria-label={label}
          onFocus={(event) => {
            returnFocus.current = event.currentTarget;
          }}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
          Actions
        </DropdownMenuTrigger>
        <DropdownMenuContent
          container={container}
          aria-label={label}
          finalFocus={() => !handoff.current}
        >
          <DropdownMenuItem label="View sample" onClick={view}>
            <Eye size={18} aria-hidden="true" /> View sample
          </DropdownMenuItem>
          <DropdownMenuItem
            label="Copy sample"
            onClick={() =>
              setMessage("Copy sample selected. Clipboard unchanged.")
            }
          >
            <Copy size={18} aria-hidden="true" /> Copy sample
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            Move sample (unavailable)
          </DropdownMenuItem>
          <DropdownMenuSeparator className="pilot-menu-separator" />
          <DropdownMenuItem
            label="Delete sample"
            destructive
            onClick={() =>
              setMessage("Delete sample selected. No data was deleted.")
            }
          >
            <Trash2 size={18} aria-hidden="true" /> Delete sample
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <>
      <section id="kit-menus" className="surface-card ui-stack menu-pilot">
        <header className="menu-pilot-heading">
          <div>
            <h2>Action menu comparison</h2>
            <p className="muted-text text-sm">
              Local samples only. Production menus are unchanged.
            </p>
          </div>
          <Badge tone="warning">Experimental · Base UI</Badge>
        </header>
        <p className="muted-text text-sm">
          Candidate: Arrow keys, Home/End and typing move through actions.
          Escape closes and returns focus; Tab leaves the menu. View
          demonstrates panel focus handoff. Copy and Delete only report a local
          selection.
        </p>
        <div className="menu-pilot-frame">
          <WorkspaceFrame
            resizable
            panel={
              panel ? (
                <WorkingPanel
                  title="Local sample details"
                  eyebrow="MENU FOCUS DEMONSTRATION"
                  onClose={() => setPanel(false)}
                  onAfterClose={() =>
                    returnFocus.current?.focus({ preventScroll: true })
                  }
                  footer={
                    <button
                      className="button button-secondary"
                      onClick={() => setPanel(false)}
                    >
                      Close sample details
                    </button>
                  }
                >
                  <p>
                    The menu closes before focus settles on this panel heading.
                    No editor, record lookup or persistence is simulated.
                  </p>
                  <button
                    className="button button-secondary"
                    onClick={() => setMessage("Panel action selected locally.")}
                  >
                    Try local panel action
                  </button>
                </WorkingPanel>
              ) : undefined
            }
          >
            <div className="ui-stack">
              <div className="menu-pilot-comparison">
                <article className="menu-pilot-case">
                  <h3>Current disclosure</h3>
                  <p className="muted-text text-sm">
                    Native details with ordinary Tab-to-button navigation.
                  </p>
                  <ActionMore title="current menu comparison">
                    <button
                      onClick={() =>
                        setMessage("Current menu action selected locally.")
                      }
                    >
                      View current sample
                    </button>
                    <button disabled>Move current sample (unavailable)</button>
                  </ActionMore>
                </article>
                <article className="menu-pilot-case">
                  <h3>Candidate menu</h3>
                  <p className="muted-text text-sm">
                    Nonmodal, positioned portal with menu keyboard behavior.
                  </p>
                  {candidate("Candidate sample actions")}
                </article>
              </div>
              <div className="menu-pilot-heading">
                <h3>Clipped-scroller boundary</h3>
                <button
                  className="button button-secondary"
                  onClick={() => {
                    if (scroller.current)
                      scroller.current.scrollTop =
                        scroller.current.scrollHeight;
                  }}
                >
                  Show lower boundary
                </button>
              </div>
              <div
                ref={scroller}
                className="menu-pilot-scroller"
                tabIndex={0}
                role="region"
                aria-label="Menu positioning scroll test"
              >
                <div className="menu-pilot-scroll-content">
                  <p className="muted-text text-sm">
                    Scroll this local test area to its lower edge. The popup
                    mounts outside this clipping boundary.
                  </p>
                  <div className="menu-pilot-boundary-row">
                    <strong>Sample phase boundary</strong>
                    {candidate("Boundary sample actions")}
                  </div>
                </div>
              </div>
            </div>
          </WorkspaceFrame>
        </div>
        <p role="status" className="muted-text text-sm">
          {message}
        </p>
        <p className="muted-text text-sm">
          Uses this page&apos;s appearance and density settings. Shell-local
          portals only; native-dialog integration and production adoption are
          not approved.
        </p>
      </section>
      {/* Sibling of the sample frame, never inside its clipped main/panel scroller. */}
      <div ref={setContainer} data-menu-pilot-host="" />
    </>
  );
}
