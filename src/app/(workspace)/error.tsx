"use client";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold">Unable to load this page</h1>
      <p className="muted-text my-4" role="alert">
        The service is temporarily unavailable. Please try again or contact the
        administrator.
      </p>
      <button type="button" className="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
