type PageHeaderProps = {
  title: string;
  description?: string;
  children?: React.ReactNode;
};
export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <header
      className="page-header flex flex-wrap items-start justify-between gap-4 border-b pb-6"
      style={{ borderColor: "var(--border)" }}
    >
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p
            className="mt-2 max-w-2xl text-sm"
            style={{ color: "var(--muted)" }}
          >
            {description}
          </p>
        )}
      </div>
      {children}
    </header>
  );
}
