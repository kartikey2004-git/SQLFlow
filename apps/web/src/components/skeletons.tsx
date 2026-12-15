import { cn } from "@sql-learn/ui/lib/utils";
import { Skeleton as BaseSkeleton } from "@sql-learn/ui/components/skeleton";

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <BaseSkeleton className={cn("rounded-none bg-neutral-200/80", className)} {...props} />;
}

function Status({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

const panel = "border border-neutral-200 bg-white shadow-sm";

export function AssignmentListSkeleton() {
  return (
    <Status label="Loading problems" className="min-h-screen bg-neutral-50">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-8 flex flex-col gap-3">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full max-w-md" />
        </div>
        <div className="mb-6 grid grid-cols-3 gap-px border border-neutral-200 bg-neutral-200">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-3 bg-white px-5 py-4">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-1 w-full" />
            </div>
          ))}
        </div>
        <div className="mb-6 flex flex-col gap-3 md:flex-row md:justify-between">
          <Skeleton className="h-10 w-full md:max-w-sm" />
          <Skeleton className="h-10 w-full md:w-96" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-4 border border-neutral-200 bg-white p-6 shadow-sm">
              <Skeleton className="h-5 w-14" />
              <Skeleton className="h-5 w-3/4" />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="mt-2 h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    </Status>
  );
}

export function EditorSkeleton() {
  return (
    <Status label="Loading editor" className="flex h-full flex-col gap-3 bg-white p-4">
      {[40, 65, 30, 55, 20].map((width, i) => (
        <Skeleton key={i} className="h-3" style={{ width: `${width}%` }} />
      ))}
    </Status>
  );
}

export function AssignmentWorkspaceSkeleton() {
  return (
    <Status label="Loading assignment" className="flex min-h-[calc(100dvh-65px)] flex-col bg-neutral-50 lg:h-[calc(100dvh-65px)] lg:overflow-hidden">
      <div className="flex shrink-0 items-center justify-between border-b border-neutral-200 bg-white px-4 py-3.5 sm:px-6">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className={cn(panel, "flex flex-col gap-4 p-5")}>
          <Skeleton className="h-5 w-14" />
          <Skeleton className="h-7 w-2/3" />
          <div className="mt-2 flex flex-col gap-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-5/6" />
          </div>
          <Skeleton className="mt-4 h-3 w-24" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="hidden min-h-0 flex-col gap-3 lg:flex">
          <div className={cn(panel, "flex-[1.1]")}>
            <EditorSkeleton />
          </div>
          <div className={cn(panel, "flex flex-1 flex-col gap-3 p-4")}>
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      </div>
    </Status>
  );
}

export function SettingsSkeleton() {
  return (
    <Status label="Loading settings" className="min-h-dvh bg-neutral-50">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Skeleton className="mb-6 h-4 w-32" />
        <div className="mb-8 flex items-center gap-4">
          <Skeleton className="size-14 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>
        <div className="grid gap-8 md:grid-cols-[21rem_minmax(0,1fr)]">
          <div className="grid grid-cols-3 gap-1 md:flex md:flex-col">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
          <SettingsCardsSkeleton />
        </div>
      </div>
    </Status>
  );
}

export function SettingsCardsSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="flex flex-col gap-6">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-lg border border-neutral-200 bg-white">
          <div className="flex flex-col gap-2 border-b border-neutral-100 px-6 py-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
          <div className="flex flex-col gap-3 px-6 py-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatTilesSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-px overflow-hidden border border-neutral-200 bg-neutral-200">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-2 bg-white px-3 py-4 sm:px-5">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-7 w-10" />
        </div>
      ))}
    </div>
  );
}
