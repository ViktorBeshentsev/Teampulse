import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module holds a singleton toast list, so each test gets a fresh
// instance via vi.resetModules() rather than reusing shared state.
async function freshToastModule() {
  vi.resetModules();
  return import("./toast");
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("showToast / subscribeToToasts", () => {
  it("notifies a subscriber with the new toast", async () => {
    const { showToast, subscribeToToasts } = await freshToastModule();
    const listener = vi.fn();
    subscribeToToasts(listener);

    showToast("Hello");

    expect(listener).toHaveBeenCalledWith([expect.objectContaining({ message: "Hello" })]);
  });

  it("notifies every subscriber", async () => {
    const { showToast, subscribeToToasts } = await freshToastModule();
    const first = vi.fn();
    const second = vi.fn();
    subscribeToToasts(first);
    subscribeToToasts(second);

    showToast("Hi");

    expect(first).toHaveBeenCalledWith([expect.objectContaining({ message: "Hi" })]);
    expect(second).toHaveBeenCalledWith([expect.objectContaining({ message: "Hi" })]);
  });

  it("auto-removes the toast after the display timeout", async () => {
    const { showToast, subscribeToToasts } = await freshToastModule();
    const listener = vi.fn();
    subscribeToToasts(listener);

    showToast("Bye soon");
    vi.advanceTimersByTime(3000);

    expect(listener).toHaveBeenLastCalledWith([]);
  });

  it("stops notifying after unsubscribing", async () => {
    const { showToast, subscribeToToasts } = await freshToastModule();
    const listener = vi.fn();
    const unsubscribe = subscribeToToasts(listener);
    unsubscribe();

    showToast("Should not be seen");

    expect(listener).not.toHaveBeenCalled();
  });
});
