import { useEffect, useState } from "react";
import { api, errorText } from "../lib/api.js";
import { useWorkspace } from "./WorkspaceLayout.jsx";
import { PRIORITIES, STATUSES, TYPES, canEdit, describeEvent } from "../lib/constants.js";
import { timeAgo } from "../lib/format.js";

// 이슈 상세 (오른쪽 패널, 휴대폰에서는 전체 화면). 항목을 바꾸면 바로 저장
export default function IssueDrawer({ issueId, onClose, onChanged, onDeleted }) {
  const { members, me } = useWorkspace();
  const [issue, setIssue] = useState(null);
  const [draft, setDraft] = useState({ title: "", description: "" });
  const [labelInput, setLabelInput] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [tab, setTab] = useState("comments");

  const load = () =>
    api(`/issues/${issueId}`)
      .then(({ issue }) => {
        setIssue(issue);
        setDraft({ title: issue.title, description: issue.description });
      })
      .catch((err) => setError(errorText(err)));

  useEffect(() => {
    setIssue(null);
    setError("");
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueId]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const editable = issue && canEdit(issue.role);

  const save = async (changes) => {
    setError("");
    try {
      await api(`/issues/${issueId}`, { method: "PATCH", body: changes });
      await load();
      onChanged();
    } catch (err) {
      setError(errorText(err));
      load();
    }
  };

  const saveText = (field) => {
    const value = draft[field];
    if (value === issue[field]) return;
    if (field === "title" && !value.trim()) {
      setDraft((d) => ({ ...d, title: issue.title }));
      return;
    }
    save({ [field]: value });
  };

  const addLabel = (e) => {
    e.preventDefault();
    const label = labelInput.trim();
    if (!label || issue.labels.includes(label)) return setLabelInput("");
    setLabelInput("");
    save({ labels: [...issue.labels, label] });
  };

  const postComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      const { comments } = await api(`/issues/${issueId}/comments`, { method: "POST", body: { body: comment } });
      setIssue((i) => ({ ...i, comments }));
      setComment("");
    } catch (err) {
      setError(errorText(err));
    }
  };

  const deleteComment = async (id) => {
    if (!confirm("댓글을 지울까요?")) return;
    try {
      await api(`/comments/${id}`, { method: "DELETE" });
      setIssue((i) => ({ ...i, comments: i.comments.filter((c) => c.id !== id) }));
    } catch (err) {
      setError(errorText(err));
    }
  };

  const remove = async () => {
    if (!confirm(`${issue.project_key}-${issue.number} 이슈를 지울까요? 되돌릴 수 없어요.`)) return;
    try {
      await api(`/issues/${issueId}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <div className="drawer-wrap" role="dialog" aria-modal="true" aria-label="이슈 상세">
      <button className="drawer-scrim" onClick={onClose} aria-label="닫기" />
      <div className="drawer">
        <header className="drawer-head">
          <span className="issue-key">{issue ? `${issue.project_key}-${issue.number}` : "…"}</span>
          <span className="grow" />
          {editable && <button className="btn btn-sm btn-danger-ghost" onClick={remove}>삭제</button>}
          <button className="icon-btn" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        {error && <p className="form-error">{error}</p>}
        {!issue ? (
          !error && <p className="muted pad">불러오는 중…</p>
        ) : (
          <div className="drawer-body">
            <textarea
              className="title-input"
              value={draft.title}
              rows={1}
              maxLength={200}
              readOnly={!editable}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value.replace(/\n/g, "") }))}
              onBlur={() => saveText("title")}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
              aria-label="제목"
            />

            <div className="props">
              <label>상태</label>
              <select value={issue.status} disabled={!editable} onChange={(e) => save({ status: e.target.value })}>
                {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <label>담당자</label>
              <select value={issue.assignee_id ?? ""} disabled={!editable} onChange={(e) => save({ assigneeId: e.target.value ? Number(e.target.value) : null })}>
                <option value="">없음</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.id ? " (나)" : ""}</option>)}
              </select>
              <label>우선순위</label>
              <select value={issue.priority} disabled={!editable} onChange={(e) => save({ priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <label>유형</label>
              <select value={issue.type} disabled={!editable} onChange={(e) => save({ type: e.target.value })}>
                {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <label>마감일</label>
              <input type="date" value={issue.due_date || ""} disabled={!editable} onChange={(e) => save({ dueDate: e.target.value || null })} />
              <label>라벨</label>
              <div className="labels editable-labels">
                {issue.labels.map((l) => (
                  <span key={l} className="label">
                    {l}
                    {editable && <button onClick={() => save({ labels: issue.labels.filter((x) => x !== l) })} aria-label={`${l} 라벨 빼기`}>×</button>}
                  </span>
                ))}
                {editable && issue.labels.length < 10 && (
                  <form onSubmit={addLabel}>
                    <input value={labelInput} onChange={(e) => setLabelInput(e.target.value)} placeholder="+ 라벨" maxLength={20} />
                  </form>
                )}
              </div>
              <label>만든 사람</label>
              <span className="muted">{issue.reporter_name || "나간 멤버"} · {timeAgo(issue.created_at)}</span>
            </div>

            <h3>설명</h3>
            <textarea
              className="desc-input"
              value={draft.description}
              readOnly={!editable}
              rows={6}
              placeholder={editable ? "자세한 내용, 체크리스트, 링크…" : "설명이 없어요"}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              onBlur={() => saveText("description")}
            />

            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === "comments"} className={tab === "comments" ? "on" : ""} onClick={() => setTab("comments")}>댓글 {issue.comments.length}</button>
              <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>변경 기록</button>
            </div>

            {tab === "comments" ? (
              <>
                <ul className="comments">
                  {issue.comments.map((c) => (
                    <li key={c.id}>
                      <span className="avatar">{(c.author_name || "?").slice(0, 1)}</span>
                      <div className="grow">
                        <div className="small"><b>{c.author_name || "나간 멤버"}</b> <span className="muted">{timeAgo(c.created_at)}</span></div>
                        <p className="comment-body">{c.body}</p>
                      </div>
                      {(c.author_id === me.id || issue.role === "owner") && <button className="btn-link small" onClick={() => deleteComment(c.id)}>지우기</button>}
                    </li>
                  ))}
                </ul>
                <form className="comment-form" onSubmit={postComment}>
                  <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="댓글 남기기" rows={2} maxLength={5000}
                    onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && postComment(e)} />
                  <button className="btn btn-primary btn-sm" disabled={!comment.trim()}>등록</button>
                </form>
              </>
            ) : (
              <ul className="history">
                {[...issue.events].reverse().map((e) => (
                  <li key={e.id}>
                    <b>{e.actor_name || "나간 멤버"}</b> {describeEvent(e, members)}
                    <span className="muted small"> · {timeAgo(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
