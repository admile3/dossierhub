import type { ReactNode } from "react";
import { PageHeader, PageBreadcrumbs } from "@/components/shared/page-header";
export function LibraryHeader({
  onCreate,
  disabled = false,
  actions,
}: {
  onCreate?: () => void;
  disabled?: boolean;
  actions?: ReactNode;
}) {
  return (
    <PageHeader
      title="Record Library"
      eyebrow="Academic records"
      description="Your teaching, research, service, and professional accomplishments—organized for the selected workspace."
      breadcrumbs={
        <PageBreadcrumbs
          items={[
            { label: "Home", href: "/dashboard" },
            { label: "Record Library" },
          ]}
        />
      }
    >
      {actions}
      <button
        className="button"
        type="button"
        disabled={disabled || !onCreate}
        onClick={onCreate}
      >
        Add Record
      </button>
    </PageHeader>
  );
}
