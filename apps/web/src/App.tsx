import { useEffect, useState } from "react";
import type { TaskStatus } from "@teampulse/shared";
import { useTasks } from "./hooks/useTasks";
import StatusFilter from "./components/StatusFilter";
import TaskList from "./components/TaskList";
import CreateTaskModal from "./components/CreateTaskModal";
import "./App.css";

function App() {
  const [status, setStatus] = useState("loading...");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all">("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const tasksQuery = useTasks(statusFilter === "all" ? undefined : statusFilter);

  useEffect(() => {
    fetch("/health")
      .then((res) => res.json())
      .then((data) => setStatus(data.status))
      .catch(() => setStatus("unreachable"));
  }, []);

  return (
    <>
      <h1>TeamPulse</h1>
      <p>API: {status}</p>

      <div className="task-board">
        <div className="task-board-header">
          <StatusFilter value={statusFilter} onChange={setStatusFilter} />
          <button onClick={() => setIsModalOpen(true)}>New task</button>
        </div>

        {tasksQuery.isLoading && <p>Loading tasks…</p>}
        {tasksQuery.isError && <p>Failed to load tasks.</p>}
        {tasksQuery.data && <TaskList tasks={tasksQuery.data} />}
      </div>

      {isModalOpen && <CreateTaskModal onClose={() => setIsModalOpen(false)} />}
    </>
  );
}

export default App;
