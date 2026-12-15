import { useCallback, useEffect, useRef } from "react";

export function useAbortSignal(): () => AbortSignal | undefined {
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;

    return () => controller.abort();
  }, []);

  return useCallback(() => controllerRef.current?.signal, []);
}
