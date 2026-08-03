import { useEffect, useState } from "react";
import { useTasks } from "./hooks/useTasks";
import { useStatusFilter } from "./hooks/useStatusFilter";
import { usePriorityFilter } from "./hooks/usePriorityFilter";
import StatusFilter from "./components/StatusFilter";
import PriorityFilter from "./components/PriorityFilter";
import TaskList from "./components/TaskList";
import CreateTaskModal from "./components/CreateTaskModal";
import "./App.css";

function App() {
  const [status, setStatus] = useState("loading...");
  const [statusFilter, setStatusFilter] = useStatusFilter();
  const [priorityFilter, setPriorityFilter] = usePriorityFilter();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const tasksQuery = useTasks(
    statusFilter === "all" ? undefined : statusFilter,
    priorityFilter === "all" ? undefined : priorityFilter,
  );

  useEffect(() => {
    fetch("/health")
      .then((res) => res.json())
      .then((data) => setStatus(data.status))
      .catch(() => setStatus("unreachable"));
  }, []);

  return (
    <>
      <header className="app-header">
        <h1 className="app-header-title">TeamPulse</h1>
        <span className="app-header-status">API: {status}</span>
      </header>

      <div className="task-board">
        <div className="task-board-header">
          <StatusFilter value={statusFilter} onChange={setStatusFilter} />
          <PriorityFilter value={priorityFilter} onChange={setPriorityFilter} />
          <button className="new-task-button" onClick={() => setIsModalOpen(true)}>
            + New task
          </button>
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
