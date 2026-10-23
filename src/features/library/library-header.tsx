import { PageHeader, PageBreadcrumbs } from "@/components/shared/page-header";
export function LibraryHeader({
  onCreate,
  disabled = false,
}: {
  onCreate?: () => void;
  disabled?: boolean;
}) {
  return (
    <PageHeader
      title="Record Library"
      eyebrow="Academic records"
      description="Your teaching, research, service, and professional accomplishments—organized in one account-wide library."
      breadcrumbs={
        <PageBreadcrumbs
          items={[
            { label: "Home", href: "/dashboard" },
            { label: "Record Library" },
          ]}
        />
      }
    >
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
