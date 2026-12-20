"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Search, X } from "lucide-react";
import type { AssignmentSummary } from "@sql-learn/types";
import { useAuth } from "@/context/AuthContext";
import { getAllProgress } from "@/services/progress.service";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@sql-learn/ui/components/select";

type Difficulty = AssignmentSummary["difficulty"];
type Filter = "all" | Difficulty;
type StatusFilter = "all" | "todo" | "attempted" | "solved";
type Status = Exclude<StatusFilter, "all">;
type Sort = "newest" | "oldest" | "easiest" | "hardest";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Any status" },
  { value: "todo", label: "To do" },
  { value: "attempted", label: "In progress" },
  { value: "solved", label: "Solved" },
];

const sortOptions: { value: Sort; label: string }[] = [
  { value: "easiest", label: "Easiest first" },
  { value: "hardest", label: "Hardest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
];

const difficultyRank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

const difficultyStyles: Record<Difficulty, { label: string; className: string }> = {
  easy: { label: "Easy", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  medium: { label: "Medium", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  hard: { label: "Hard", className: "bg-red-50 text-red-700 ring-red-200" },
};

const dateFormatter = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function StatusBadge({ status }: { status: Status }) {
  if (status === "solved") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <Check className="size-3.5" />
        Solved
      </span>
    );
  }

  if (status === "attempted") {
    return <span className="text-xs font-medium text-amber-700">In progress</span>;
  }

  return <span className="text-xs text-neutral-400">Not started</span>;
}

function DifficultyPill({ difficulty }: { difficulty: Difficulty }) {
  const style = difficultyStyles[difficulty];

  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${style.className}`}>
      {style.label}
    </span>
  );
}

export function AssignmentBrowser({ assignments }: { assignments: AssignmentSummary[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<Sort>("easiest");
  const { user } = useAuth();

  const progressQuery = useQuery({
    queryKey: ["progress", "all", user?.id],
    queryFn: getAllProgress,
    enabled: Boolean(user),
  });

  const signedIn = Boolean(user);

  const statusById = useMemo(() => {
    const map = new Map<number, Status>();

    for (const entry of progressQuery.data ?? []) {
      if (entry.progress.isCompleted) map.set(entry.assignmentId, "solved");
      else if (entry.progress.attemptCount > 0) map.set(entry.assignmentId, "attempted");
    }

    return map;
  }, [progressQuery.data]);

  const statusOf = (id: number): Status => statusById.get(id) ?? "todo";

  const summary = useMemo(() => {
    const levels: Record<Difficulty, { solved: number; total: number }> = {
      easy: { solved: 0, total: 0 },
      medium: { solved: 0, total: 0 },
      hard: { solved: 0, total: 0 },
    };

    for (const assignment of assignments) {
      levels[assignment.difficulty].total += 1;
      if (statusById.get(assignment.id) === "solved") levels[assignment.difficulty].solved += 1;
    }

    return levels;
  }, [assignments, statusById]);

  const resume = useMemo(() => {
    const entries = (progressQuery.data ?? []).filter(
      (e) => !e.progress.isCompleted && e.progress.attemptCount > 0 && assignments.some((a) => a.id === e.assignmentId),
    );

    entries.sort((a, b) => b.progress.lastAttemptAt.localeCompare(a.progress.lastAttemptAt));

    return entries[0] ?? null;
  }, [progressQuery.data, assignments]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase().replace(/\s+/g, " ");
    const filtered = assignments.filter((assignment) => {
      if (filter !== "all" && assignment.difficulty !== filter) return false;
      if (statusFilter !== "all" && (statusById.get(assignment.id) ?? "todo") !== statusFilter) return false;
      if (!needle) return true;

      return (
        assignment.title.toLowerCase().replace(/\s+/g, " ").includes(needle) ||
        assignment.question.toLowerCase().replace(/\s+/g, " ").includes(needle)
      );
    });

    return filtered.sort((a, b) => {
      switch (sort) {
        case "oldest":
          return a.id - b.id;
        case "easiest":
          return difficultyRank[a.difficulty] - difficultyRank[b.difficulty] || a.id - b.id;
        case "hardest":
          return difficultyRank[b.difficulty] - difficultyRank[a.difficulty] || a.id - b.id;
        default:
          return b.id - a.id;
      }
    });
  }, [assignments, query, filter, statusFilter, sort, statusById]);

  const hasActiveFilters = query.trim() !== "" || filter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setQuery("");
    setFilter("all");
    setStatusFilter("all");
  };

  const resumeAssignment = resume ? assignments.find((a) => a.id === resume.assignmentId) : null;

  return (
    <div className="flex flex-col gap-6">
      {signedIn && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-px overflow-hidden border border-neutral-200 bg-neutral-200">
            {(["easy", "medium", "hard"] as const).map((level) => {
              const { solved, total } = summary[level];
              const pct = total === 0 ? 0 : Math.round((solved / total) * 100);

              return (
                <div key={level} className="flex flex-col gap-2 bg-white px-5 py-4">
                  <span className="text-xs uppercase tracking-wider text-neutral-500">{difficultyStyles[level].label}</span>
                  <span className="text-2xl font-semibold tabular-nums text-neutral-900">
                    {solved}
                    <span className="text-base font-normal text-neutral-400"> / {total}</span>
                  </span>
                  <div
                    className="h-1 w-full bg-neutral-100"
                    role="progressbar"
                    aria-label={`${difficultyStyles[level].label} solved`}
                    aria-valuenow={solved}
                    aria-valuemin={0}
                    aria-valuemax={total}
                  >
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {resumeAssignment && (
            <Link
              href={`/assignments/${resumeAssignment.id}`}
              className="group flex items-center justify-between gap-4 border border-emerald-200 bg-emerald-50 px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <div className="flex min-w-0 flex-col">
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-700">Continue where you left off</span>
                <span className="truncate text-sm font-semibold text-neutral-900">{resumeAssignment.title}</span>
              </div>
              <ChevronRight className="size-5 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="relative w-full md:max-w-sm">
          <span className="sr-only">Search problems</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or question"
            className="h-10 w-full border border-neutral-200 bg-white pl-9 pr-3 text-sm text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 focus:border-emerald-600 focus:ring-[3px] focus:ring-emerald-600/15 focus-visible:ring-[3px] focus-visible:ring-emerald-600/40"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3">
        {signedIn && (
          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as StatusFilter)}>
            <SelectTrigger aria-label="Filter by status" className="h-10 min-w-36 rounded-none border-neutral-200 bg-white hover:bg-white dark:bg-white dark:hover:bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusFilters.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Select value={sort} onValueChange={(value) => setSort(value as Sort)}>
          <SelectTrigger aria-label="Sort problems" className="h-10 min-w-36 rounded-none border-neutral-200 bg-white hover:bg-white dark:bg-white dark:hover:bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div role="group" aria-label="Filter by difficulty" className="flex items-center gap-1 border border-neutral-200 bg-white p-1">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={
                filter === item.value
                  ? "bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                  : "px-3 py-1.5 text-sm text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              }
            >
              {item.label}
            </button>
          ))}
        </div>
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-neutral-500">
        <span role="status" aria-live="polite">
          Showing <span className="font-medium text-neutral-900">{visible.length}</span> of {assignments.length}
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <X className="size-3.5" />
            Clear filters
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
          <p className="text-sm text-neutral-500">No problems match your search.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 text-sm font-medium text-emerald-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            Reset search and filters
          </button>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((assignment) => (
            <li key={assignment.id} className="flex">
              <Link
                href={`/assignments/${assignment.id}`}
                className="group flex w-full flex-col gap-4 border border-neutral-200 bg-white p-6 shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <div className="flex items-center justify-start gap-3">
                  <DifficultyPill difficulty={assignment.difficulty} />
                </div>

                <h2 className="text-base font-semibold text-neutral-900 group-hover:text-emerald-800">
                  {assignment.title}
                </h2>

                <p className="line-clamp-3 text-sm leading-relaxed text-neutral-600">
                  {assignment.question}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-neutral-100 pt-4">
                  {signedIn ? (
                    <StatusBadge status={statusOf(assignment.id)} />
                  ) : (
                    <span className="font-mono text-xs text-neutral-500">
                      Added {dateFormatter.format(new Date(assignment.createdAt))}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700">
                    Start
                    <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
