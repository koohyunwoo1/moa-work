import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./lib/auth.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import InvitePage from "./pages/InvitePage.jsx";
import WorkspacesPage from "./pages/WorkspacesPage.jsx";
import WorkspaceLayout from "./components/WorkspaceLayout.jsx";
import HomePage from "./pages/HomePage.jsx";
import BoardPage from "./pages/BoardPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";

// 문서 편집기는 커서 문서를 열 때만 불러온다
const DocPage = lazy(() => import("./pages/DocPage.jsx"));

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route path="/" element={<RequireAuth><WorkspacesPage /></RequireAuth>} />
      <Route path="/w/:wid" element={<RequireAuth><WorkspaceLayout /></RequireAuth>}>
        <Route index element={<HomePage />} />
        <Route path="p/:pid" element={<BoardPage />} />
        <Route path="d/:pageId" element={<Suspense fallback={<div className="page-pad muted">문서 여는 중…</div>}><DocPage /></Suspense>} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
