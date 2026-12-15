import Link from "next/link";
import { Button } from "@sql-learn/ui/components/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="text-sm text-neutral-500">The page you are looking for does not exist.</p>
      <Button asChild>
        <Link href="/assignments">Go to problems</Link>
      </Button>
    </main>
  );
}
