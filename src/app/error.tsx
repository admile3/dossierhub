"use client";
import { SignOut } from "@/features/auth/sign-out";
export default function ApplicationError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="text-2xl font-semibold">Unable to open your workspace</h1>
      <p className="my-4" role="alert">
        The service is temporarily unavailable. Please try again or contact the
        administrator.
      </p>
      <div className="flex flex-wrap gap-4">
        <button className="button" onClick={reset}>
          Try again
        </button>
        <SignOut />
      </div>
    </main>
  );
}
