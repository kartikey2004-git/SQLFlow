import { useEffect, useRef } from "react";
import { updateProgress } from "@/services/progress.service";

const DEBOUNCE_MS = 2000;

export function useDraftAutosave({
  assignmentId,
  userId,
  query,
  save,
}: {
  assignmentId: number | undefined;
  userId: number | undefined;
  query: string;
  save: (updates: { lastQuery: string }) => void;
}) {
  const latest = useRef({ query: "", saved: "" });

  useEffect(() => {
    if (!assignmentId || !userId || !query.trim()) return;
    latest.current.query = query;
    const timeout = setTimeout(() => {
      latest.current.saved = query;
      save({ lastQuery: query });
    }, DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [query, assignmentId, userId, save]);

  useEffect(() => {
    if (!assignmentId || !userId) return;

    const flush = () => {
      const { query: pending, saved } = latest.current;

      if (pending.trim() && pending !== saved) {
        latest.current.saved = pending;
        updateProgress(assignmentId, { lastQuery: pending }).catch(() => {});
      }
    };

    window.addEventListener("beforeunload", flush);

    return () => {
      window.removeEventListener("beforeunload", flush);
      flush();
    };
  }, [assignmentId, userId]);
}
