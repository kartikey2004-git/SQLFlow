import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const initSandbox = vi.hoisted(() => vi.fn());
const updateProgress = vi.hoisted(() => vi.fn());

vi.mock("@/services/sandbox.service", () => ({ initSandbox }));
vi.mock("@/services/progress.service", () => ({ updateProgress }));

import { useDraftAutosave } from "./use-draft-autosave";
import { useSandbox } from "./use-sandbox";

beforeEach(() => {
  vi.useFakeTimers();
  initSandbox.mockReset();
  updateProgress.mockReset().mockResolvedValue({});
});

afterEach(() => vi.useRealTimers());

describe("useDraftAutosave", () => {
  it("saves once, 2s after the last keystroke", () => {
    const save = vi.fn();
    const { rerender } = renderHook(
      ({ query }) => useDraftAutosave({ assignmentId: 1, userId: 9, query, save }),
      { initialProps: { query: "select" } },
    );

    act(() => vi.advanceTimersByTime(1500));
    rerender({ query: "select 1" });
    act(() => vi.advanceTimersByTime(1500));
    expect(save).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(600));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ lastQuery: "select 1" });
  });

  it("ignores empty drafts and missing users", () => {
    const save = vi.fn();
    renderHook(() => useDraftAutosave({ assignmentId: 1, userId: 9, query: "   ", save }));
    renderHook(() => useDraftAutosave({ assignmentId: 1, userId: undefined, query: "select 1", save }));
    act(() => vi.advanceTimersByTime(5000));
    expect(save).not.toHaveBeenCalled();
  });

  it("flushes an unsaved edit when the page unmounts", () => {
    const save = vi.fn();
    const { unmount } = renderHook(() => useDraftAutosave({ assignmentId: 1, userId: 9, query: "select 2", save }));
    unmount();
    expect(updateProgress).toHaveBeenCalledWith(1, { lastQuery: "select 2" });
  });

  it("does not flush a draft that was already saved", () => {
    const save = vi.fn();
    const { unmount } = renderHook(() => useDraftAutosave({ assignmentId: 1, userId: 9, query: "select 3", save }));
    act(() => vi.advanceTimersByTime(2100));
    unmount();
    expect(updateProgress).not.toHaveBeenCalled();
  });
});

describe("useSandbox", () => {
  const signal = () => undefined;

  it("becomes ready once provisioning succeeds", async () => {
    initSandbox.mockResolvedValue({});
    const { result } = renderHook(() => useSandbox(1, 9, signal));
    expect(result.current.loading).toBe(true);
    await act(async () => {});
    expect(result.current).toMatchObject({ loading: false, ready: true, error: null });
  });

  it("reports the failure and can retry", async () => {
    initSandbox.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({});
    const { result } = renderHook(() => useSandbox(1, 9, signal));
    await act(async () => {});
    expect(result.current).toMatchObject({ ready: false, error: "boom" });

    act(() => result.current.retry());
    await act(async () => {});
    expect(result.current).toMatchObject({ ready: true, error: null });
  });

  it("flags a stalled worker after 20 seconds", async () => {
    initSandbox.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useSandbox(1, 9, signal));
    expect(result.current.slow).toBe(false);
    await act(async () => vi.advanceTimersByTime(20_500));
    expect(result.current.slow).toBe(true);
  });

  it("does nothing until there is an assignment and a user", () => {
    renderHook(() => useSandbox(undefined, undefined, signal));
    expect(initSandbox).not.toHaveBeenCalled();
  });
});
