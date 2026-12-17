import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PublicShell } from "@/components/shared/public-shell";

export default function Home() {
  return (
    <PublicShell>
      <section className="public-intro">
        <h1>
          Your academic work, <em>organized.</em>
        </h1>
        <p>
          Keep your records and supporting documents together as you prepare for
          a doctoral defense or tenure review.
        </p>
        <Link href="/login" className="button">
          Sign in <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
      <div className="public-paths">
        <section>
          <h2>Doctoral defense</h2>
          <p>
            Map out your dissertation milestones, keep committee meetings on the
            calendar, and track the revisions still on your list.
          </p>
        </section>
        <section>
          <h2>Tenure review</h2>
          <p>
            Collect publications, teaching evaluations, and service records.
            Link the evidence to your review requirements as you go.
          </p>
        </section>
      </div>
    </PublicShell>
  );
}
