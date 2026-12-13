import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api, errorText } from "../lib/api.js";
import { useWorkspace } from "../components/WorkspaceLayout.jsx";
import { PRIORITIES, STATUSES, TYPES } from "../lib/constants.js";
import IssueCard from "../components/IssueCard.jsx";
import IssueDrawer from "../components/IssueDrawer.jsx";

// 상태별로 나누기 (서버가 이미 position 순으로 줌)
const group = (issues) => Object.fromEntries(STATUSES.map((s) => [s.id, issues.filter((i) => i.status === s.id)]));

function SortableCard({ issue, onOpen, disabled }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: issue.id, disabled });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }} {...attributes} {...listeners}>
      <IssueCard issue={issue} onOpen={onOpen} />
    </div>
  );
}

function Column({ status, issues, onOpen, editable, onQuickAdd }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status.id}` });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onQuickAdd(status.id, title);
    setTitle("");
  };
  return (
    <section className={`column ${isOver ? "over" : ""}`} aria-label={status.label}>
      <header className="column-head">
        <span className={`dot status-${status.id}`} />
        <b>{status.label}</b>
        <span className="count">{issues.length}</span>
        <span className="grow" />
        {editable && <button className="icon-btn" onClick={() => setAdding((v) => !v)} aria-label={`${status.label}에 이슈 추가`}>＋</button>}
      </header>
      {adding && (
        <form className="quick-add" onSubmit={submit}>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="무엇을 해야 하나요? (Enter)" maxLength={200} onKeyDown={(e) => e.key === "Escape" && setAdding(false)} />
        </form>
      )}
      <SortableContext items={issues.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="column-body">
          {issues.map((issue) => <SortableCard key={issue.id} issue={issue} onOpen={onOpen} disabled={!editable} />)}
          {issues.length === 0 && <div className="column-empty">비어 있어요</div>}
        </div>
      </SortableContext>
    </section>
  );
}

export default function BoardPage() {
  const { pid } = useParams();
  const { members, editable, refreshProjects } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [project, setProject] = useState(null);
  const [columns, setColumns] = useState(null);
  const [filters, setFilters] = useState({ q: "", assignee: "", priority: "", type: "" });
  const [error, setError] = useState("");
  const [activeId, setActiveId] = useState(null);
  const dragStart = useRef(null); // 끌기 시작할 때의 칸 상태 (실패하면 되돌리기)

  const openIssueId = params.get("issue") ? Number(params.get("issue")) : null;
  const openIssue = (id) => setParams((p) => { const next = new URLSearchParams(p); next.set("issue", id); return next; });
  const closeIssue = () => setParams((p) => { const next = new URLSearchParams(p); next.delete("issue"); return next; });

  const query = useMemo(() => new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString(), [filters]);
  const load = useCallback(async () => {
    try {
      const data = await api(`/projects/${pid}/issues${query ? `?${query}` : ""}`);
      setColumns(group(data.issues));
    } catch (err) {
      setError(errorText(err));
    }
  }, [pid, query]);

  useEffect(() => {
    setProject(null);
    api(`/projects/${pid}`).then((d) => setProject(d.project)).catch((err) => setError(errorText(err)));
  }, [pid]);
  useEffect(() => {
    const t = setTimeout(load, filters.q ? 250 : 0); // 검색어는 입력이 멈추면
    return () => clearTimeout(t);
  }, [load, filters.q]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // 휴대폰: 살짝 길게 눌러야 끌기 시작 (그냥 스크롤과 구분)
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const findColumn = (id) => {
    if (typeof id === "string" && id.startsWith("col:")) return id.slice(4);
    return Object.keys(columns).find((key) => columns[key].some((i) => i.id === id));
  };

  const onDragStart = ({ active }) => {
    setActiveId(active.id);
    dragStart.current = columns;
  };

  // 다른 칸 위로 가면 그 칸으로 미리 옮겨 보여 주기
  const onDragOver = ({ active, over }) => {
    if (!over) return;
    const from = findColumn(active.id);
    const to = findColumn(over.id);
    if (!from || !to || from === to) return;
    setColumns((prev) => {
      const moving = prev[from].find((i) => i.id === active.id);
      const target = prev[to].filter((i) => i.id !== active.id);
      const overIndex = target.findIndex((i) => i.id === over.id);
      target.splice(overIndex >= 0 ? overIndex : target.length, 0, { ...moving, status: to });
      return { ...prev, [from]: prev[from].filter((i) => i.id !== active.id), [to]: target };
    });
  };

  const onDragEnd = async ({ active, over }) => {
    setActiveId(null);
    if (!over) {
      setColumns(dragStart.current);
      return;
    }
    const status = findColumn(active.id);
    let list = columns[status];
    const oldIndex = list.findIndex((i) => i.id === active.id);
    const overIndex = list.findIndex((i) => i.id === over.id);
    if (overIndex >= 0 && overIndex !== oldIndex) {
      list = [...list];
      const [item] = list.splice(oldIndex, 1);
      list.splice(overIndex, 0, item);
    }
    const index = list.findIndex((i) => i.id === active.id);
    const original = Object.values(dragStart.current).flat().find((i) => i.id === active.id);
    const beforeId = list[index - 1]?.id ?? null;
    const afterId = list[index + 1]?.id ?? null;
    // 제자리면 서버에 안 보냄
    const startList = dragStart.current[original.status];
    const startIndex = startList.findIndex((i) => i.id === active.id);
    if (original.status === status && startIndex === index) return;

    setColumns((prev) => ({ ...prev, [status]: list.map((i) => (i.id === active.id ? { ...i, status } : i)) }));
    try {
      await api(`/issues/${active.id}/move`, { method: "POST", body: { status, beforeId, afterId } });
      if (original.status !== status) refreshProjects();
    } catch (err) {
      setColumns(dragStart.current);
      setError(errorText(err));
    }
  };

  const quickAdd = async (status, title) => {
    try {
      await api(`/projects/${pid}/issues`, { method: "POST", body: { title, status } });
      await load();
      refreshProjects();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const active = activeId && columns ? Object.values(columns).flat().find((i) => i.id === activeId) : null;
  const labels = useMemo(() => [...new Set(Object.values(columns || {}).flat().flatMap((i) => i.labels))].sort(), [columns]);

  return (
    <div className="board-page">
      <div className="board-head">
        <div>
          <span className="project-key">{project?.key}</span>
          <h1 className="page-title inline">{project?.name || "…"}</h1>
        </div>
        <div className="filters">
          <input type="search" placeholder="검색 (제목, 번호)" value={filters.q} onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))} />
          <select value={filters.assignee} onChange={(e) => setFilters((f) => ({ ...f, assignee: e.target.value }))} aria-label="담당자">
            <option value="">모든 담당자</option>
            <option value="none">담당자 없음</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))} aria-label="우선순위">
            <option value="">모든 우선순위</option>
            {PRIORITIES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <select value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))} aria-label="유형">
            <option value="">모든 유형</option>
            {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          {labels.length > 0 && (
            <select value={filters.label || ""} onChange={(e) => setFilters((f) => ({ ...f, label: e.target.value }))} aria-label="라벨">
              <option value="">모든 라벨</option>
              {labels.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          )}
        </div>
      </div>
      {error && <p className="form-error board-error" onClick={() => setError("")}>{error} (눌러서 닫기)</p>}

      {!columns ? (
        <p className="page-pad muted">불러오는 중…</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { setActiveId(null); setColumns(dragStart.current); }}>
          <div className="board">
            {STATUSES.map((s) => (
              <Column key={s.id} status={s} issues={columns[s.id]} onOpen={openIssue} editable={editable} onQuickAdd={quickAdd} />
            ))}
          </div>
          <DragOverlay>{active ? <IssueCard issue={active} dragging /> : null}</DragOverlay>
        </DndContext>
      )}

      {openIssueId && (
        <IssueDrawer
          issueId={openIssueId}
          onClose={closeIssue}
          onChanged={() => { load(); refreshProjects(); }}
          onDeleted={() => { closeIssue(); load(); refreshProjects(); }}
        />
      )}
    </div>
  );
}
