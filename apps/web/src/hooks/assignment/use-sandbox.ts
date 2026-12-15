import { useCallback, useEffect, useState } from "react";
import { initSandbox } from "@/services/sandbox.service";

const SLOW_AFTER_MS = 20_000;

interface SandboxState {
  loading: boolean;
  ready: boolean;
  error: string | null;
}

export function useSandbox(
  assignmentId: number | undefined,
  userId: number | undefined,
  getSignal: () => AbortSignal | undefined,
) {
  const [state, setState] = useState<SandboxState>({ loading: true, ready: false, error: null });
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!assignmentId || !userId) return;
    let cancelled = false;

    (async () => {
      setState((s) => ({ ...s, loading: true, error: null }));

      try {
        await initSandbox(assignmentId, undefined, getSignal());
        if (!cancelled) setState({ loading: false, ready: true, error: null });
      } catch (err) {
        if (!cancelled) {
          setState({
            loading: false,
            ready: false,
            error: err instanceof Error ? err.message : "Failed to initialize workspace",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [assignmentId, userId, attempt, getSignal]);

  useEffect(() => {
    if (!state.loading) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);

    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [state.loading, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const markReady = useCallback(() => setState({ loading: false, ready: true, error: null }), []);

  return { ...state, slow, retry, markReady };
}
