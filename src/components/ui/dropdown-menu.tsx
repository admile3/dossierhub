"use client";
// Adapted from shadcn/ui Base menu, commit 4aaea19d9cff3e0908e12a8c1d504b8c5ec34610.
// Local changes: minimal exports, explicit portal host, DossierHub CSS, no cn/icons.
// MIT notice: docs/third-party/shadcn-ui-LICENSE.txt. Showcase-only pending approval.
import { Menu } from "@base-ui/react/menu";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuSeparator = Menu.Separator;

export function DropdownMenuContent({
  container,
  align = "end",
  side = "bottom",
  sideOffset = 6,
  ...props
}: Menu.Popup.Props &
  Pick<Menu.Positioner.Props, "align" | "side" | "sideOffset"> & {
    /** Required: preserve scoped theme tokens and stay outside clipped scrollers. */
    container: HTMLElement | null;
  }) {
  if (!container) return null;
  return (
    <Menu.Portal container={container}>
      <Menu.Positioner
        className="pilot-menu-positioner"
        positionMethod="fixed"
        align={align}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={8}
      >
        <Menu.Popup {...props} className="pilot-menu-popup" />
      </Menu.Positioner>
    </Menu.Portal>
  );
}

export function DropdownMenuItem({
  destructive = false,
  ...props
}: Menu.Item.Props & { destructive?: boolean }) {
  return (
    <Menu.Item
      {...props}
      className="pilot-menu-item"
      data-destructive={destructive || undefined}
    />
  );
}
