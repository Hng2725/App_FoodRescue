import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useApiResource } from "../shared/hooks/useApiResource";
import { useDebouncedValue } from "../shared/hooks/useDebouncedValue";

it("loads a generic resource and aborts the old request when the loader changes", async () => {
  const signals: AbortSignal[] = [];
  const first = (signal: AbortSignal) => {
    signals.push(signal);
    return new Promise<number>(() => {});
  };
  const second = async () => 42;
  const hook = renderHook(({ load }) => useApiResource(load), { initialProps: { load: first } });
  expect(hook.result.current.status).toBe("loading");
  hook.rerender({ load: second });
  await waitFor(() => expect(hook.result.current).toEqual({ status: "success", data: 42 }));
  expect(signals[0].aborted).toBe(true);
});

it("reports a failed resource", async () => {
  const error = new Error("offline");
  const load = async () => { throw error; };
  const { result } = renderHook(() => useApiResource(load));
  await waitFor(() => expect(result.current).toEqual({ status: "error", error }));
});

it("debounces generic values and discards intermediate values", async () => {
  vi.useFakeTimers();
  try {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 50), { initialProps: { value: 1 } });
    rerender({ value: 2 });
    await act(() => vi.advanceTimersByTimeAsync(30));
    rerender({ value: 3 });
    await act(() => vi.advanceTimersByTimeAsync(30));
    expect(result.current).toBe(1);
    await act(() => vi.advanceTimersByTimeAsync(20));
    expect(result.current).toBe(3);
  } finally {
    vi.useRealTimers();
  }
});
