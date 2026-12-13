import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { ROLE_LABEL } from "../lib/constants.js";

export const LAST_WORKSPACE_KEY = "moa:lastWorkspace";

// 첫 화면: 마지막으로 쓴 워크스페이스로 바로 가거나, 목록/새로 만들기
export default function WorkspacesPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [workspaces, setWorkspaces] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [picking] = useState(() => new URLSearchParams(window.location.search).has("pick"));

  useEffect(() => {
    api("/workspaces")
      .then((data) => setWorkspaces(data.workspaces))
      .catch((err) => setError(errorText(err)));
  }, []);

  if (workspaces && !picking) {
    const last = localStorage.getItem(LAST_WORKSPACE_KEY);
    const target = workspaces.find((w) => String(w.id) === last) || (workspaces.length === 1 ? workspaces[0] : null);
    if (target) return <Navigate to={`/w/${target.id}`} replace />;
  }

  const create = async (e) => {
    e.preventDefault();
    try {
      const data = await api("/workspaces", { method: "POST", body: { name } });
      navigate(`/w/${data.workspace.id}`);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card wide">
        <div className="brand brand-lg"><img src="/icon.svg" alt="" />모아</div>
        <p className="muted">{user.name}님의 워크스페이스</p>
        {workspaces?.length > 0 && (
          <ul className="ws-list">
            {workspaces.map((w) => (
              <li key={w.id}>
                <Link to={`/w/${w.id}`}>
                  <span className="ws-avatar">{w.name.slice(0, 1)}</span>
                  <span className="grow"><b>{w.name}</b><small className="muted"> · {ROLE_LABEL[w.role]} · 멤버 {w.member_count}명</small></span>
                  <span aria-hidden>›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <form className="inline-form" onSubmit={create}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 워크스페이스 이름 (예: 내 작업, 우리 팀)" maxLength={60} required />
          <button className="btn btn-primary">만들기</button>
        </form>
        {error && <p className="form-error">{error}</p>}
        <button className="btn-link small" onClick={logout}>로그아웃</button>
      </div>
    </div>
  );
}
