import { act, renderHook } from "@testing-library/react";
import useAutomaticRead from "./useAutomaticRead";

test("slow polls never overlap and yield to an editor or changed query", () => {
  jest.useFakeTimers();
  try {
    const read = jest.fn((controller, background) => background ? new Promise(() => {}) : undefined);
    const view = renderHook(({ task, locked }) => useAutomaticRead(task, locked), {
      initialProps: { task: read, locked: false },
    });
    expect(read.mock.calls[0][1]).toBe(false);
    act(() => jest.advanceTimersByTime(60000));
    expect(read).toHaveBeenCalledTimes(2);
    expect(read.mock.calls[1][1]).toBe(true);
    view.rerender({ task: read, locked: true });
    expect(read.mock.calls[1][0].signal.aborted).toBe(true);
    act(() => jest.advanceTimersByTime(30000));
    expect(read).toHaveBeenCalledTimes(2);
    view.rerender({ task: read, locked: false });
    act(() => jest.advanceTimersByTime(30000));
    const next = jest.fn();
    view.rerender({ task: next, locked: false });
    expect(read.mock.calls[2][0].signal.aborted).toBe(true);
    expect(next.mock.calls[0][1]).toBe(false);
    view.unmount();
    expect(next.mock.calls[0][0].signal.aborted).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
