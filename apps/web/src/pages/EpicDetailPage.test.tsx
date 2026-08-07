import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EpicDetailPage from "./EpicDetailPage";
import * as tasksApi from "../api/tasks";

vi.mock("../api/tasks");

// MDXEditor renders a contentEditable toolbar-heavy DOM jsdom can't
// meaningfully drive — same substitution TaskDetailPanel.test.tsx uses.
vi.mock("../components/MarkdownEditor", () => ({
  default: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (markdown: string) => void;
    placeholder?: string;
  }) => (
    <textarea
      aria-label={placeholder}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

const EPIC = {
  id: "epic-1",
  title: "Redesign onboarding",
  description: "A big multi-sprint effort",
  workspaceId: "ws-1",
  key: "TP-E1",
  priority: "medium" as const,
  isEpic: true,
  createdAt: "",
  updatedAt: "",
};

function TaskRouteMarker() {
  const { taskId } = useParams<{ taskId: string }>();
  return <p>Task route: {taskId}</p>;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/workspace/TP/epic/TP-E1"]}>
        <Routes>
          <Route path="/workspace/:workspaceKey/epic/:epicKey" element={<EpicDetailPage />} />
          <Route path="/task/:taskId" element={<TaskRouteMarker />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("EpicDetailPage", () => {
  beforeEach(() => {
    vi.mocked(tasksApi.getTaskByKey).mockResolvedValue(EPIC);
    vi.mocked(tasksApi.getTask).mockResolvedValue(EPIC);
    vi.mocked(tasksApi.listTasks).mockResolvedValue([]);
  });

  it("renders the epic's key, title, and description", async () => {
    renderPage();

    await screen.findByText("TP-E1");
    expect(screen.getByRole("heading", { name: "Redesign onboarding" })).toBeInTheDocument();
    expect(screen.getByText("A big multi-sprint effort")).toBeInTheDocument();
  });

  it("shows an empty state when no tasks are linked", async () => {
    renderPage();

    await screen.findByText("No tasks linked to this epic yet.");
  });

  it("lists tasks linked to the epic and navigates via the generic task route on click", async () => {
    vi.mocked(tasksApi.listTasks).mockResolvedValue([
      {
        id: "task-1",
        title: "Build the new flow",
        workspaceId: "ws-1",
        columnId: "col-1",
        key: "TP-1",
        priority: "medium",
        epicId: "epic-1",
        createdAt: "",
        updatedAt: "",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByText("Build the new flow"));

    await screen.findByText("Task route: task-1");
    expect(tasksApi.listTasks).toHaveBeenCalledWith(undefined, undefined, "epic-1", undefined);
  });

  it("edits and saves the epic's description", async () => {
    // useUpdateTask's onSettled invalidates and refetches ["task", id] after
    // the optimistic patch — the refetch must also reflect the save (its
    // first call, on mount, still returns the original so the pre-edit view
    // is realistic), or it would revert the optimistic update back to stale.
    vi.mocked(tasksApi.updateTask).mockResolvedValue({ ...EPIC, description: "Updated" });
    vi.mocked(tasksApi.getTask).mockResolvedValueOnce(EPIC).mockResolvedValue({ ...EPIC, description: "Updated" });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Edit description" }));
    const editor = screen.getByLabelText("Add a description");
    await user.clear(editor);
    await user.type(editor, "Updated");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Updated");
    expect(tasksApi.updateTask).toHaveBeenCalledWith("epic-1", { description: "Updated" });
  });

  it("shows a not-found message for a missing epic", async () => {
    vi.mocked(tasksApi.getTaskByKey).mockRejectedValue(new Error("404"));

    renderPage();

    await screen.findByText("Epic not found.");
  });
});
