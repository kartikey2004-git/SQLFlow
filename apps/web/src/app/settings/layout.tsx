"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Database, Lightbulb, Link2, Monitor, ShieldCheck, User as UserIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@sql-learn/ui/lib/utils";
import { Avatar, AvatarFallback } from "@sql-learn/ui/components/avatar";
import { SettingsSkeleton } from "@/components/skeletons";

const TABS = [
  { href: "/settings/account", label: "Account", description: "Profile, password, danger zone", icon: UserIcon },
  { href: "/settings/connections", label: "Sign-in methods", description: "Google, GitHub, password", icon: Link2 },
  { href: "/settings/sessions", label: "Devices", description: "Where you're signed in", icon: Monitor },
];

const PRODUCT_POINTS = [
  { icon: Database, text: "A real PostgreSQL database per problem" },
  { icon: ShieldCheck, text: "Automatic grading with hidden tests" },
  { icon: Lightbulb, text: "Step-by-step AI hints when you're stuck" },
];

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, pathname, router]);

  if (loading || !user) {
    return <SettingsSkeleton />;
  }

  return (
    <div className="min-h-dvh bg-neutral-50">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Link
          href="/assignments"
          className="mb-6 inline-flex items-center gap-1 text-sm text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          <ArrowLeft className="size-4" />
          Back to practice
        </Link>

        <header className="mb-8 flex items-center gap-4">
          <Avatar size="lg" className="size-14">
            <AvatarFallback className="bg-emerald-600 text-lg font-medium text-white">
              {initialsOf(user.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-neutral-900">{user.displayName}</h1>
            <p className="truncate text-sm text-neutral-500">{user.email}</p>
          </div>
        </header>

        <div className="grid gap-8 md:grid-cols-[21rem_minmax(0,1fr)]">
          <aside className="flex flex-col gap-6">
          <div className="hidden flex-col gap-3 border border-neutral-200 bg-white p-4 md:flex">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-700">SQL Learn</span>
              <p className="text-sm text-neutral-600">
                Learn SQL by writing real queries against live databases.
              </p>
            </div>
            <ul className="flex flex-col gap-2">
              {PRODUCT_POINTS.map((point) => (
                <li key={point.text} className="flex items-start gap-2 text-xs text-neutral-600">
                  <point.icon className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  {point.text}
                </li>
              ))}
            </ul>
            <Link
              href="/assignments"
              className="text-sm font-medium text-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              Go to practice
            </Link>
          </div>
          <nav aria-label="Settings" className="grid grid-cols-3 gap-1 md:flex md:flex-col">
            {TABS.map((tab) => {
              const active = pathname === tab.href;

              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-w-0 flex-col items-center gap-1 rounded-md px-2 py-2 text-center text-xs transition-colors md:flex-row md:gap-3 md:px-3 md:text-left md:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600",
                    active
                      ? "bg-emerald-50 font-medium text-emerald-800"
                      : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900",
                  )}
                >
                  <tab.icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="flex min-w-0 flex-col">
                    {tab.label}
                    <span className="hidden text-xs font-normal text-neutral-500 md:block">{tab.description}</span>
                  </span>
                </Link>
              );
            })}
          </nav>
          </aside>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
