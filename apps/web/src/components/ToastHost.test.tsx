import { render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function freshToastHost() {
  vi.resetModules();
  const { showToast } = await import("../lib/toast");
  const { default: ToastHost } = await import("./ToastHost");
  return { showToast, ToastHost };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ToastHost", () => {
  it("renders a toast pushed via showToast", async () => {
    const { showToast, ToastHost } = await freshToastHost();
    render(<ToastHost />);

    act(() => {
      showToast("Invites sent successfully.");
    });

    expect(screen.getByText("Invites sent successfully.")).toBeInTheDocument();
  });

  it("removes the toast after the display timeout", async () => {
    const { showToast, ToastHost } = await freshToastHost();
    render(<ToastHost />);

    act(() => {
      showToast("Temporary");
    });
    expect(screen.getByText("Temporary")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.queryByText("Temporary")).not.toBeInTheDocument();
  });
});
