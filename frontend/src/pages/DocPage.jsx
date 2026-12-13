import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/mantine";
import { ko } from "@blocknote/core/locales";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { api, ApiError, errorText } from "../lib/api.js";
import { useWorkspace } from "../components/WorkspaceLayout.jsx";
import { canEdit } from "../lib/constants.js";
import { timeAgo } from "../lib/format.js";

const SAVE_DELAY_MS = 1200;
const ICONS = ["📄", "📝", "📌", "💡", "✅", "📅", "🎯", "🚀", "📚", "🧪", "🐛", "💬", "🔒", "⭐", "🗂️", "🧭"];

// 블록 편집기 본체 (문서가 바뀌면 key 로 새로 만든다)
function Editor({ initialContent, editable, onChange }) {
  const editor = useCreateBlockNote({
    initialContent: initialContent?.length ? initialContent : undefined,
    dictionary: ko,
  });
  return <BlockNoteView editor={editor} editable={editable} theme="light" onChange={() => onChange(editor.document)} />;
}

export default function DocPage() {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const { wid, refreshPages, pages } = useWorkspace();
  const [page, setPage] = useState(null);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("saved"); // saved / dirty / saving / conflict / error
  const [error, setError] = useState("");
  const [iconOpen, setIconOpen] = useState(false);

  // 저장 대기 중인 변경 + 버전 (동시에 두 번 저장하지 않도록 ref 로 관리)
  const pending = useRef({});
  const version = useRef(0);
  const saving = useRef(false);
  const timer = useRef(null);

  useEffect(() => {
    setPage(null);
    setError("");
    setStatus("saved");
    pending.current = {};
    api(`/pages/${pageId}`)
      .then(({ page }) => {
        setPage(page);
        setTitle(page.title);
        version.current = page.version;
      })
      .catch((err) => setError(errorText(err)));
    return () => clearTimeout(timer.current);
  }, [pageId]);

  const flush = useCallback(async () => {
    if (saving.current || !Object.keys(pending.current).length) return;
    const changes = pending.current;
    pending.current = {};
    saving.current = true;
    setStatus("saving");
    try {
      const { page: saved } = await api(`/pages/${pageId}`, { method: "PATCH", body: { ...changes, version: version.current } });
      version.current = saved.version;
      setPage((p) => ({ ...p, ...saved }));
      if (changes.title !== undefined || changes.icon !== undefined) refreshPages();
      setStatus(Object.keys(pending.current).length ? "dirty" : "saved");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setStatus("conflict");
        pending.current = {};
        return;
      }
      pending.current = { ...changes, ...pending.current }; // 다음에 다시 시도
      setStatus("error");
      setError(errorText(err));
    } finally {
      saving.current = false;
    }
    if (Object.keys(pending.current).length) timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }, [pageId, refreshPages]);

  const queue = useCallback((changes) => {
    if (status === "conflict") return;
    pending.current = { ...pending.current, ...changes };
    setStatus("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }, [flush, status]);

  // 저장 안 된 채로 창을 닫으려 하면 경고
  useEffect(() => {
    const warn = (e) => {
      if (Object.keys(pending.current).length || saving.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // 다른 문서로 이동할 때 남은 변경은 바로 저장
  useEffect(() => () => {
    if (Object.keys(pending.current).length) {
      clearTimeout(timer.current);
      flush();
    }
  }, [flush]);

  const remove = async () => {
    const childCount = pages.filter((p) => p.parent_id === page.id).length;
    if (!confirm(`이 문서${childCount ? `와 하위 문서 ${childCount}개` : ""}를 지울까요? 되돌릴 수 없어요.`)) return;
    try {
      pending.current = {};
      await api(`/pages/${pageId}`, { method: "DELETE" });
      await refreshPages();
      navigate(`/w/${wid}`, { replace: true });
    } catch (err) {
      setError(errorText(err));
    }
  };

  if (error && !page) return <p className="page-pad form-error">{error}</p>;
  if (!page) return <p className="page-pad muted">불러오는 중…</p>;
  const editable = canEdit(page.role);

  const statusText = {
    saved: `저장됨 · ${page.updated_by_name ? `${page.updated_by_name}, ` : ""}${timeAgo(page.updated_at)}`,
    dirty: "고치는 중…",
    saving: "저장 중…",
    error: "저장 실패 — 다시 시도할게요",
    conflict: "",
  }[status];

  return (
    <div className="doc-page">
      <div className="doc-toolbar">
        <span className={`save-state ${status}`}>{statusText}</span>
        <span className="grow" />
        {!editable && <span className="pill">보기 전용</span>}
        {editable && <button className="btn btn-sm btn-danger-ghost" onClick={remove}>삭제</button>}
      </div>

      {status === "conflict" && (
        <div className="conflict">
          다른 사람이 먼저 이 문서를 고쳤어요. 내가 방금 고친 내용은 저장되지 않았어요.
          <button className="btn btn-sm" onClick={() => window.location.reload()}>최신 내용 불러오기</button>
        </div>
      )}

      <div className="doc">
        <div className="doc-icon-wrap">
          <button className="doc-icon" disabled={!editable} onClick={() => setIconOpen((v) => !v)} aria-label="아이콘 바꾸기">{page.icon || "📄"}</button>
          {iconOpen && (
            <div className="icon-picker">
              {ICONS.map((icon) => (
                <button key={icon} onClick={() => { setPage((p) => ({ ...p, icon })); queue({ icon }); setIconOpen(false); }}>{icon}</button>
              ))}
            </div>
          )}
        </div>
        <input
          className="doc-title"
          value={title}
          placeholder="제목 없음"
          maxLength={200}
          readOnly={!editable}
          onChange={(e) => { setTitle(e.target.value); queue({ title: e.target.value }); }}
        />
        <Editor key={page.id} initialContent={page.content} editable={editable && status !== "conflict"} onChange={(content) => queue({ content })} />
      </div>
    </div>
  );
}
