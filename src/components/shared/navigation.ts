import {
  BookOpen,
  Target,
  ListTodo,
  LayoutDashboard,
  BriefcaseBusiness,
  Search,
  CalendarDays,
} from "lucide-react";

// Shared by the sidebar and Dashboard. Only actual modules receive workspace cards.
export const destinations = [
  {
    id: "dashboard",
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "requirements",
    href: "/requirements",
    label: "Requirements & Tasks",
    icon: ListTodo,
  },
  { id: "calendar", href: "/calendar", label: "Calendar", icon: CalendarDays },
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
  {
    id: "academic-tracks",
    href: "/academic-tracks",
    label: "Academic Tracks",
    icon: Target,
  },
  { id: "search", href: "/search", label: "Search", icon: Search },
  {
    id: "academic-workspaces",
    href: "/academic-workspaces",
    label: "Manage workspaces",
    icon: BriefcaseBusiness,
  },
] as const;
