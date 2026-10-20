import {
  Award,
  BookOpen,
  FileText,
  FlaskConical,
  GraduationCap,
  Layers,
  Mic,
  Users,
} from "lucide-react";
import { recordCategories } from "@/schemas/record";
import { CategoryCard, type CategoryCardData } from "./category-card";
import { dashboardSectionIds } from "./sections";

export const dashboardCategories = [
  {
    category: "teaching",
    title: recordCategories.teaching,
    description: "Courses, instruction, mentoring, and learning support.",
    icon: GraduationCap,
    accentColor: "var(--category-teaching)",
  },
  {
    category: "research",
    title: recordCategories.research,
    description:
      "Research projects, investigations, and scholarly contributions.",
    icon: FlaskConical,
    accentColor: "var(--category-research)",
  },
  {
    category: "service",
    title: recordCategories.service,
    description: "University, professional, and community service.",
    icon: Users,
    accentColor: "var(--category-service)",
  },
  {
    category: "publication",
    title: recordCategories.publication,
    description: "Articles, books, chapters, and other published work.",
    icon: BookOpen,
    accentColor: "var(--category-publication)",
  },
  {
    category: "presentation",
    title: recordCategories.presentation,
    description:
      "Conference talks, posters, panels, and invited presentations.",
    icon: Mic,
    accentColor: "var(--category-presentation)",
  },
  {
    category: "award",
    title: recordCategories.award,
    description: "Recognition, distinctions, fellowships, and honors.",
    icon: Award,
    accentColor: "var(--category-award)",
  },
  {
    category: "professional_development",
    title: recordCategories.professional_development,
    description: "Workshops, training, certifications, and continued learning.",
    icon: FileText,
    accentColor: "var(--category-professional_development)",
  },
  {
    category: "other",
    title: recordCategories.other,
    description:
      "Additional accomplishments that belong in your academic record.",
    icon: Layers,
    accentColor: "var(--category-other)",
  },
] satisfies readonly CategoryCardData[];

export function AcademicCategories({
  cards = dashboardCategories,
}: {
  cards?: readonly CategoryCardData[];
}) {
  return (
    <section
      id={dashboardSectionIds.categories}
      aria-labelledby={`${dashboardSectionIds.categories}-title`}
    >
      <header className="ui-heading-gap">
        <h2
          id={`${dashboardSectionIds.categories}-title`}
          tabIndex={-1}
          className="text-xl font-semibold"
        >
          Academic categories
        </h2>
        <p className="muted-text ui-space-top-sm text-sm">
          Browse your accomplishments by category.
        </p>
      </header>
      <div className="dashboard-category-grid">
        {cards.map((card) => (
          <CategoryCard key={card.category} data={card} />
        ))}
      </div>
    </section>
  );
}
