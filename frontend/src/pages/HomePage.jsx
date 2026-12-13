import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useWorkspace } from "../components/WorkspaceLayout.jsx";
import { STATUS_LABEL } from "../lib/constants.js";
import { dueInfo, timeAgo } from "../lib/format.js";

// 새 프로젝트 키 추천: 영문 이름이면 앞 글자, 아니면 PRJ
const suggestKey = (name) => {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]/.test(letters) ? letters.slice(0, 4).padEnd(2, "X") : "PRJ";
};

export default function HomePage() {
  const { wid, workspace, editable, projects, refreshProjects } = useWorkspace();
  const navigate = useNavigate();
  const [home, setHome] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null); // 새 프로젝트 입력 중이면 { name, key }

  useEffect(() => {
    api(`/workspaces/${wid}/home`)
      .then(setHome)
      .catch((err) => setError(errorText(err)));
  }, [wid, projects]);

  const createProject = async (e) => {
    e.preventDefault();
    try {
      const { project } = await api(`/workspaces/${wid}/projects`, { method: "POST", body: form });
      await refreshProjects();
      navigate(`/w/${wid}/p/${project.id}`);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="page-pad">
      <h1 className="page-title">{workspace.name}</h1>
      {error && <p className="form-error">{error}</p>}

      <div className="home-grid">
        <section className="card">
          <h2>내 할 일</h2>
          {!home && <p className="muted">불러오는 중…</p>}
          {home?.myIssues.length === 0 && <p className="muted">나에게 배정된 일이 없어요 🎉</p>}
          <ul className="row-list">
            {home?.myIssues.map((issue) => {
              const due = dueInfo(issue.due_date);
              return (
                <li key={issue.id}>
                  <Link to={`/w/${wid}/p/${issue.project_id}?issue=${issue.id}`}>
                    <span className="issue-key">{issue.project_key}-{issue.number}</span>
                    <span className="grow ellipsis">{issue.title}</span>
                    <span className={`pill status-${issue.status}`}>{STATUS_LABEL[issue.status]}</span>
                    {due && <span className={`due due-${due.tone}`}>{due.text}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card">
          <h2>최근 문서</h2>
          {home?.recentPages.length === 0 && <p className="muted">왼쪽 메뉴의 ＋ 로 첫 문서를 만들어 보세요.</p>}
          <ul className="row-list">
            {home?.recentPages.map((page) => (
              <li key={page.id}>
                <Link to={`/w/${wid}/d/${page.id}`}>
                  <span>{page.icon || "📄"}</span>
                  <span className="grow ellipsis">{page.title || "제목 없음"}</span>
                  <small className="muted">{page.updated_by_name} · {timeAgo(page.updated_at)}</small>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="card span-2">
          <div className="card-head">
            <h2>프로젝트</h2>
            {editable && !form && <button className="btn btn-sm" onClick={() => setForm({ name: "", key: "" })}>＋ 새 프로젝트</button>}
          </div>
          {form && (
            <form className="project-form" onSubmit={createProject}>
              <input
                autoFocus
                placeholder="프로젝트 이름"
                value={form.name}
                maxLength={80}
                required
                onChange={(e) => setForm((f) => ({ name: e.target.value, key: f.keyTouched ? f.key : suggestKey(e.target.value), keyTouched: f.keyTouched }))}
              />
              <input
                className="key-input"
                placeholder="키 (예: MOA)"
                value={form.key}
                maxLength={10}
                required
                title="이슈 번호 앞에 붙어요. 영문 대문자로 시작하는 2~10자"
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value.toUpperCase(), keyTouched: true }))}
              />
              <button className="btn btn-primary">만들기</button>
              <button type="button" className="btn" onClick={() => setForm(null)}>취소</button>
              <small className="muted full">키는 이슈 번호 앞에 붙어요 (예: {form.key || "MOA"}-1). 나중에 못 바꿔요.</small>
            </form>
          )}
          {projects.length === 0 && !form && <p className="muted">프로젝트를 만들면 칸반 보드로 할 일을 관리할 수 있어요.</p>}
          <div className="project-grid">
            {projects.map((p) => (
              <Link key={p.id} to={`/w/${wid}/p/${p.id}`} className="project-card">
                <span className="project-key">{p.key}</span>
                <b className="ellipsis">{p.name}</b>
                <small className="muted">진행 중 {p.open_count} · 전체 {p.issue_count}</small>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
