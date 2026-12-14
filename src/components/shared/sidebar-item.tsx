import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { MouseEventHandler } from "react";

/** One navigation-row presentation for the application shell and local previews. */
export function SidebarItem({
  href,
  label,
  icon: Icon,
  active,
  onClick,
  demonstration = false,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  demonstration?: boolean;
}) {
  return (
    <Link
      className="workspace-nav-item"
      href={demonstration ? "#workspace" : href}
      prefetch={demonstration ? false : undefined}
      title={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      <Icon aria-hidden="true" size={20} />
      <span className="workspace-label">{label}</span>
    </Link>
  );
}
