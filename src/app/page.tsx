import Link from "next/link";
import { AppShell } from "@/components/shared/app-shell";
import { PageHeader } from "@/components/shared/page-header";
const pillars = [
  {
    title: "Academic library",
    detail:
      "Maintain one canonical record of accomplishments and supporting evidence.",
  },
  {
    title: "Preparation",
    detail:
      "Organize requirements, portfolios, and milestones by academic track.",
  },
  {
    title: "Dossier builder",
    detail: "Assemble reusable records into structured, versioned submissions.",
  },
];
export default function Home() {
  return (
    <AppShell>
      <PageHeader
        appearance="plain"
        title="Your academic work, organized"
        description="A foundation preview for graduate defense preparation and faculty promotion and tenure. Sign in to begin your private workspace."
      >
        <Link href="/login" className="button">
          Sign in
        </Link>
      </PageHeader>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {pillars.map((p) => (
          <section
            key={p.title}
            className="rounded-xl border bg-white p-6"
            style={{ borderColor: "var(--border)" }}
          >
            <h2 className="font-semibold">{p.title}</h2>
            <p
              className="mt-3 text-sm leading-6"
              style={{ color: "var(--muted)" }}
            >
              {p.detail}
            </p>
          </section>
        ))}
      </div>
    </AppShell>
  );
}
