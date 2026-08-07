import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import TopBarUserMenu from "./components/layout/TopBarUserMenu";
import BoardPage from "./pages/BoardPage";
import TaskDetailPage from "./pages/TaskDetailPage";
import BoardRedirect from "./routes/BoardRedirect";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ProtectedRoute from "./routes/ProtectedRoute";

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute />}>
        <Route
          path="/"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <BoardRedirect />
            </AppShell>
          }
        />
        <Route
          path="/workspace/:workspaceKey/board/:boardName"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <BoardPage />
            </AppShell>
          }
        />
        <Route
          path="/workspace/:workspaceKey/board/:boardName/ticket/:ticketKey"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <TaskDetailPage />
            </AppShell>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
