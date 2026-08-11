import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import TopBarUserMenu from "./components/layout/TopBarUserMenu";
import AdminPage from "./pages/AdminPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import AnalyticsPrintPage from "./pages/AnalyticsPrintPage";
import BoardPage from "./pages/BoardPage";
import EpicDetailPage from "./pages/EpicDetailPage";
import EpicsPage from "./pages/EpicsPage";
import HomePage from "./pages/HomePage";
import NotificationsPage from "./pages/NotificationsPage";
import ProfilePage from "./pages/ProfilePage";
import TaskDetailPage from "./pages/TaskDetailPage";
import TaskRedirectPage from "./pages/TaskRedirectPage";
import WorkspaceOverviewPage from "./pages/WorkspaceOverviewPage";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AdminRoute from "./routes/AdminRoute";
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
              <HomePage />
            </AppShell>
          }
        />
        <Route
          path="/workspace/:workspaceKey"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <WorkspaceOverviewPage />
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
        <Route
          path="/workspace/:workspaceKey/epics"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <EpicsPage />
            </AppShell>
          }
        />
        <Route
          path="/workspace/:workspaceKey/analytics"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <AnalyticsPage />
            </AppShell>
          }
        />
        {/* No AppShell — nav chrome doesn't belong in an exported PDF. This is
            the page apps/api's Puppeteer-driven PDF export navigates to. */}
        <Route path="/workspace/:workspaceKey/analytics/print" element={<AnalyticsPrintPage />} />
        <Route
          path="/workspace/:workspaceKey/epic/:epicKey"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <EpicDetailPage />
            </AppShell>
          }
        />
        <Route
          path="/task/:taskId"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <TaskRedirectPage />
            </AppShell>
          }
        />
        <Route
          path="/profile/:name"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <ProfilePage />
            </AppShell>
          }
        />
        <Route
          path="/notifications"
          element={
            <AppShell rightSlot={<TopBarUserMenu />}>
              <NotificationsPage />
            </AppShell>
          }
        />
        <Route element={<AdminRoute />}>
          <Route
            path="/admin"
            element={
              <AppShell rightSlot={<TopBarUserMenu />}>
                <AdminPage />
              </AppShell>
            }
          />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
