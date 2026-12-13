import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useWorkspace } from "../components/WorkspaceLayout.jsx";
import { ROLES, ROLE_LABEL } from "../lib/constants.js";
import { LAST_WORKSPACE_KEY } from "./WorkspacesPage.jsx";

export default function SettingsPage() {
  const { wid, workspace, role, me, members, refreshMembers, refreshWorkspace } = useWorkspace();
  const navigate = useNavigate();
  const isOwner = role === "owner";
  const [name, setName] = useState(workspace.name);
  const [invites, setInvites] = useState([]);
  const [newLink, setNewLink] = useState(null);
  const [inviteRole, setInviteRole] = useState("member");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (isOwner) api(`/workspaces/${wid}/invites`).then((d) => setInvites(d.invites)).catch(() => {});
  }, [wid, isOwner]);

  const run = async (fn, okMessage) => {
    setError("");
    setNotice("");
    try {
      await fn();
      if (okMessage) setNotice(okMessage);
    } catch (err) {
      setError(errorText(err));
    }
  };

  const rename = (e) => {
    e.preventDefault();
    run(async () => {
      await api(`/workspaces/${wid}`, { method: "PATCH", body: { name } });
      await refreshWorkspace();
    }, "이름을 바꿨어요.");
  };

  const createInvite = () =>
    run(async () => {
      const { invite } = await api(`/workspaces/${wid}/invites`, { method: "POST", body: { role: inviteRole } });
      setNewLink(`${window.location.origin}/invite/${invite.token}`);
      setInvites((await api(`/workspaces/${wid}/invites`)).invites);
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(newLink);
      setNotice("링크를 복사했어요. 카톡이나 메신저로 보내 주세요.");
    } catch {
      setNotice("복사가 안 되면 링크를 길게 눌러 직접 복사해 주세요.");
    }
  };

  const leaveOrRemove = (member) => {
    const self = member.id === me.id;
    if (!confirm(self ? "이 워크스페이스에서 나갈까요?" : `${member.name}님을 내보낼까요? 배정된 이슈는 담당자 없음이 돼요.`)) return;
    run(async () => {
      await api(`/workspaces/${wid}/members/${member.id}`, { method: "DELETE" });
      if (self) {
        localStorage.removeItem(LAST_WORKSPACE_KEY);
        navigate("/?pick", { replace: true });
      } else await refreshMembers();
    });
  };

  const removeWorkspace = () => {
    const typed = prompt(`워크스페이스를 지우면 모든 문서와 이슈가 사라져요.\n지우려면 이름 "${workspace.name}"을(를) 그대로 입력하세요.`);
    if (typed !== workspace.name) return;
    run(async () => {
      await api(`/workspaces/${wid}`, { method: "DELETE" });
      localStorage.removeItem(LAST_WORKSPACE_KEY);
      navigate("/?pick", { replace: true });
    });
  };

  return (
    <div className="page-pad settings">
      <h1 className="page-title">설정·멤버</h1>
      {error && <p className="form-error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {isOwner && (
        <section className="card">
          <h2>워크스페이스 이름</h2>
          <form className="inline-form" onSubmit={rename}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
            <button className="btn" disabled={name.trim() === workspace.name}>바꾸기</button>
          </form>
        </section>
      )}

      {isOwner && (
        <section className="card">
          <h2>초대하기</h2>
          <p className="muted small">링크를 받은 사람은 가입·로그인 후 바로 들어와요. 링크는 7일 동안 쓸 수 있어요.</p>
          <div className="inline-form">
            <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} aria-label="초대 권한">
              <option value="member">멤버 (읽기·쓰기)</option>
              <option value="viewer">보기 전용 (읽기·댓글)</option>
            </select>
            <button className="btn btn-primary" onClick={createInvite}>초대 링크 만들기</button>
          </div>
          {newLink && (
            <div className="invite-link">
              <input readOnly value={newLink} onFocus={(e) => e.target.select()} aria-label="초대 링크" />
              <button className="btn" onClick={copy}>복사</button>
              <small className="muted full">이 링크는 지금만 볼 수 있어요. 잃어버리면 새로 만들면 돼요.</small>
            </div>
          )}
          {invites.length > 0 && (
            <ul className="row-list">
              {invites.map((i) => (
                <li key={i.id} className="row">
                  <span className="grow">{ROLE_LABEL[i.role]} 링크 · {i.use_count}명 참여 · {new Date(i.expires_at).toLocaleDateString()}까지</span>
                  <button className="btn-link small" onClick={() => run(async () => {
                    await api(`/workspaces/${wid}/invites/${i.id}`, { method: "DELETE" });
                    setInvites((list) => list.filter((x) => x.id !== i.id));
                  }, "링크를 껐어요. 이제 그 링크로는 못 들어와요.")}>끄기</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <h2>멤버 {members.length}명</h2>
        <ul className="row-list">
          {members.map((m) => (
            <li key={m.id} className="row">
              <span className="avatar">{m.name.slice(0, 1)}</span>
              <span className="grow ellipsis"><b>{m.name}</b>{m.id === me.id && " (나)"} <small className="muted">{m.email}</small></span>
              {isOwner ? (
                <select value={m.role} onChange={(e) => run(async () => {
                  await api(`/workspaces/${wid}/members/${m.id}`, { method: "PATCH", body: { role: e.target.value } });
                  await refreshMembers();
                  if (m.id === me.id) await refreshWorkspace();
                })} aria-label={`${m.name} 권한`}>
                  {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              ) : (
                <span className="pill">{ROLE_LABEL[m.role]}</span>
              )}
              {(isOwner || m.id === me.id) && (
                <button className="btn-link small danger" onClick={() => leaveOrRemove(m)}>{m.id === me.id ? "나가기" : "내보내기"}</button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isOwner && (
        <section className="card danger-zone">
          <h2>워크스페이스 삭제</h2>
          <p className="muted small">모든 프로젝트·이슈·문서가 지워지고 되돌릴 수 없어요.</p>
          <button className="btn btn-danger" onClick={removeWorkspace}>삭제하기</button>
        </section>
      )}
    </div>
  );
}
