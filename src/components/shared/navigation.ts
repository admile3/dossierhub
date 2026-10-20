import { BookOpen, LayoutDashboard } from "lucide-react";

// Shared by the sidebar and Dashboard. Only actual modules receive workspace cards.
export const destinations = [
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
    workspace: {
      description:
        "Organize your teaching, research, service, and professional accomplishments with supporting evidence.",
    },
  },
] as const;
