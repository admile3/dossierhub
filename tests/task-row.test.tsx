// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { TaskRow } from "@/components/shared/task-row";
import { ActionMore } from "@/components/shared/action-more";
import { Badge } from "@/components/shared/visual";
afterEach(cleanup);
it.each(["High", "Normal", "Low"])(
  "shows %s priority separately from status and keeps actions independent",
  (priority) => {
    const toggle = vi.fn(),
      open = vi.fn(),
      edit = vi.fn();
    render(
      <TaskRow
        title="Prepare manuscript"
        metadata="Due December 15, 2026"
        priority={
          <Badge tone={priority === "High" ? "danger" : "neutral"}>
            {priority} priority
          </Badge>
        }
        status={<Badge tone="info">In progress</Badge>}
        complete={false}
        onToggle={toggle}
        onOpen={open}
        actions={
          <ActionMore title="Prepare manuscript">
            <button onClick={edit}>Edit task</button>
          </ActionMore>
        }
      />,
    );
    expect(screen.getByText(`${priority} priority`)).toBeVisible();
    expect(screen.getByText("In progress")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Prepare manuscript" }));
    expect(open).toHaveBeenCalledOnce();
    expect(toggle).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Complete Prepare manuscript" }),
    );
    expect(toggle).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
    const more = screen.getByLabelText("More actions for Prepare manuscript");
    fireEvent.click(more);
    fireEvent.click(screen.getByRole("button", { name: "Edit task" }));
    expect(edit).toHaveBeenCalledOnce();
    more.focus();
    fireEvent.keyDown(more, { key: "Escape" });
    expect(more.closest("details")).not.toHaveAttribute("open");
    expect(more).toHaveFocus();
    fireEvent.click(more);
    fireEvent.pointerDown(document.body);
    expect(more.closest("details")).not.toHaveAttribute("open");
  },
);
