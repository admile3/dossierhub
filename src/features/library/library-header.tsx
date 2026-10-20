export function LibraryHeader({
  onCreate,
  disabled = false,
}: {
  onCreate?: () => void;
  disabled?: boolean;
}) {
  return (
    <header className="surface-card library-module-header">
      <div>
        <p className="library-eyebrow">Academic records</p>
        <h1>Record Library</h1>
        <p className="muted-text">
          Your teaching, research, service, and professional
          accomplishments—organized in one account-wide library.
        </p>
      </div>
      <button
        className="button"
        type="button"
        disabled={disabled || !onCreate}
        onClick={onCreate}
      >
        Add Record
      </button>
    </header>
  );
}
