"use client";

import Link from "next/link";

export default function AssignmentsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-neutral-50 px-6 text-center">
      <p className="text-sm text-neutral-700" role="alert">
        Something went wrong loading this page.
      </p>
      <div className="flex items-center gap-4 text-sm">
        <button type="button" onClick={reset} className="font-medium text-emerald-700 hover:text-emerald-800">
          Try again
        </button>
        <Link href="/assignments" className="text-neutral-500 hover:text-neutral-900">
          Back to assignments
        </Link>
      </div>
    </div>
  );
}
