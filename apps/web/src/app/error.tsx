"use client";

import Link from "next/link";
import { Button } from "@sql-learn/ui/components/button";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-neutral-500">An unexpected error occurred. You can try again or head back to the problems.</p>
      <div className="flex gap-2">
        <Button type="button" onClick={reset}>
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/assignments">Go to problems</Link>
        </Button>
      </div>
    </main>
  );
}
