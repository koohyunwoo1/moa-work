import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { canEdit } from "../lib/constants.js";
import { LAST_WORKSPACE_KEY } from "../pages/WorkspacesPage.jsx";
import PageTree from "./PageTree.jsx";

const WorkspaceContext = createContext(null);
export const useWorkspace = () => useContext(WorkspaceContext);

// 워크스페이스 공통 틀: 사이드바(프로젝트·문서) + 본문. 워크스페이스 정보는 아래 화면들이 같이 씀
export default function WorkspaceLayout() {
  const { wid } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [workspace, setWorkspace] = useState(null);
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [pages, setPages] = useState([]);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const refreshProjects = useCallback(() => api(`/workspaces/${wid}/projects`).then((d) => setProjects(d.projects)), [wid]);
  const refreshPages = useCallback(() => api(`/workspaces/${wid}/pages`).then((d) => setPages(d.pages)), [wid]);
  const refreshMembers = useCallback(() => api(`/workspaces/${wid}/members`).then((d) => setMembers(d.members)), [wid]);
  const refreshWorkspace = useCallback(() => api(`/workspaces/${wid}`).then((d) => setWorkspace(d.workspace)), [wid]);

  useEffect(() => {
    setWorkspace(null);
    setError("");
    Promise.all([refreshWorkspace(), refreshMembers(), refreshProjects(), refreshPages()])
      .then(() => localStorage.setItem(LAST_WORKSPACE_KEY, wid))
      .catch((err) => {
        if (localStorage.getItem(LAST_WORKSPACE_KEY) === wid) localStorage.removeItem(LAST_WORKSPACE_KEY);
        setError(errorText(err));
      });
  }, [wid, refreshWorkspace, refreshMembers, refreshProjects, refreshPages]);

  // 화면을 옮기면 모바일 메뉴는 닫기
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const newPage = async (parentId = null) => {
    try {
      const { page } = await api(`/workspaces/${wid}/pages`, { method: "POST", body: { parentId } });
      await refreshPages();
      navigate(`/w/${wid}/d/${page.id}`);
    } catch (err) {
      alert(errorText(err));
    }
  };

  if (error) {
    return (
      <div className="center-screen">
        <p className="form-error">{error}</p>
        <Link to="/?pick" className="btn">워크스페이스 목록으로</Link>
      </div>
    );
  }
  if (!workspace) return <div className="center-screen muted">불러오는 중…</div>;

  const value = { wid: Number(wid), workspace, role: workspace.role, editable: canEdit(workspace.role), members, projects, pages, me: user, refreshProjects, refreshPages, refreshMembers, refreshWorkspace, newPage };

  return (
    <WorkspaceContext.Provider value={value}>
      <div className={`app ${menuOpen ? "menu-open" : ""}`}>
        <aside className="sidebar" aria-label="메뉴">
          <Link to="/?pick" className="ws-switch" title="워크스페이스 바꾸기">
            <span className="ws-avatar">{workspace.name.slice(0, 1)}</span>
            <span className="grow ellipsis">{workspace.name}</span>
            <span className="muted" aria-hidden>⇅</span>
          </Link>

          <nav className="side-nav">
            <NavLink end to={`/w/${wid}`}>🏠 홈</NavLink>
            <NavLink to={`/w/${wid}/settings`}>⚙️ 설정·멤버</NavLink>
          </nav>

          <div className="side-section">
            <div className="side-title">
              <span>프로젝트</span>
            </div>
            {projects.length === 0 && <p className="side-empty">홈에서 프로젝트를 만들어 보세요</p>}
            {projects.map((p) => (
              <NavLink key={p.id} to={`/w/${wid}/p/${p.id}`} className="side-item">
                <span className="project-key">{p.key}</span>
                <span className="grow ellipsis">{p.name}</span>
                {p.open_count > 0 && <span className="count">{p.open_count}</span>}
              </NavLink>
            ))}
          </div>

          <div className="side-section">
            <div className="side-title">
              <span>문서</span>
              {value.editable && <button className="icon-btn" onClick={() => newPage(null)} title="새 문서" aria-label="새 문서">＋</button>}
            </div>
            <PageTree />
          </div>

          <div className="side-footer">
            <span className="ellipsis">{user.name}</span>
            <button className="btn-link small" onClick={logout}>로그아웃</button>
          </div>
        </aside>
        <button className="scrim" aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)} />

        <div className="main">
          <header className="mobile-bar">
            <button className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="메뉴 열기">☰</button>
            <span className="ellipsis">{workspace.name}</span>
          </header>
          <Outlet />
        </div>
      </div>
    </WorkspaceContext.Provider>
  );
}
