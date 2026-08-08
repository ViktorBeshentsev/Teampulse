import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "@teampulse/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCurrentUser } from "../hooks/useAuth";
import { useCreateGithubIssue, usePrStatus } from "../hooks/useGithubIntegration";
import GithubIntegration from "./GithubIntegration";

vi.mock("../hooks/useGithubIntegration", () => ({
  useCreateGithubIssue: vi.fn(),
  usePrStatus: vi.fn(),
}));
vi.mock("../hooks/useAuth", () => ({
  useCurrentUser: vi.fn(),
}));

const baseTask: Task = {
  id: "1",
  title: "Write docs",
  workspaceId: "ws-1",
  columnId: "col-1",
  key: "TP-1",
  priority: "medium",
  createdAt: "",
  updatedAt: "",
};

describe("GithubIntegration", () => {
  const createIssueMutate = vi.fn();

  beforeEach(() => {
    createIssueMutate.mockReset();
    vi.mocked(useCreateGithubIssue).mockReturnValue({
      mutate: createIssueMutate,
      isPending: false,
    } as ReturnType<typeof useCreateGithubIssue>);
    vi.mocked(usePrStatus).mockReturnValue({ data: undefined } as ReturnType<typeof usePrStatus>);
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u1", name: "Admin", email: "admin@example.com", role: "admin" },
    } as ReturnType<typeof useCurrentUser>);
  });

  it("shows a Create issue button when the task has no linked issue", async () => {
    const user = userEvent.setup();
    render(<GithubIntegration task={baseTask} />);

    await user.click(screen.getByRole("button", { name: "Create issue" }));

    expect(createIssueMutate).toHaveBeenCalledWith("1");
  });

  it("shows the issue link instead of the button once linked", () => {
    render(
      <GithubIntegration
        task={{ ...baseTask, githubIssueNumber: 42, githubIssueUrl: "https://github.com/o/r/issues/42" }}
      />,
    );

    expect(screen.queryByRole("button", { name: "Create issue" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#42" })).toHaveAttribute(
      "href",
      "https://github.com/o/r/issues/42",
    );
  });

  it("shows the PR status badge when a linked pull request is found", () => {
    vi.mocked(usePrStatus).mockReturnValue({
      data: { state: "open", url: "https://github.com/o/r/pull/7", title: "Fix" },
    } as ReturnType<typeof usePrStatus>);

    render(
      <GithubIntegration
        task={{ ...baseTask, githubIssueNumber: 42, githubIssueUrl: "https://github.com/o/r/issues/42" }}
      />,
    );

    expect(screen.getByRole("link", { name: "PR open" })).toHaveAttribute(
      "href",
      "https://github.com/o/r/pull/7",
    );
  });

  it("hides the Create issue button for a regular user", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      data: { id: "u2", name: "Regular", email: "regular@example.com", role: "regular" },
    } as ReturnType<typeof useCurrentUser>);

    const { container } = render(<GithubIntegration task={baseTask} />);

    expect(screen.queryByRole("button", { name: "Create issue" })).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
