export const STATUSES = [
  { id: "todo", label: "할 일" },
  { id: "in_progress", label: "진행 중" },
  { id: "review", label: "검토" },
  { id: "done", label: "완료" },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.id, s.label]));

export const PRIORITIES = [
  { id: "urgent", label: "긴급" },
  { id: "high", label: "높음" },
  { id: "medium", label: "보통" },
  { id: "low", label: "낮음" },
];
export const PRIORITY_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.id, p.label]));

export const TYPES = [
  { id: "task", label: "작업" },
  { id: "bug", label: "버그" },
  { id: "story", label: "스토리" },
];
export const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.id, t.label]));

export const ROLES = [
  { id: "owner", label: "소유자" },
  { id: "member", label: "멤버" },
  { id: "viewer", label: "보기 전용" },
];
export const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.id, r.label]));
export const canEdit = (role) => role === "owner" || role === "member";

// 변경 기록 문장
const FIELD_LABEL = { status: "상태", title: "제목", priority: "우선순위", type: "유형", assignee_id: "담당자", due_date: "마감일", labels: "라벨" };
export function describeEvent(event, members) {
  if (event.field === "created") return "이슈를 만들었어요";
  if (event.field === "description") return "설명을 고쳤어요";
  const show = (value) => {
    if (value === null || value === "") return "없음";
    if (event.field === "status") return STATUS_LABEL[value] || value;
    if (event.field === "priority") return PRIORITY_LABEL[value] || value;
    if (event.field === "type") return TYPE_LABEL[value] || value;
    if (event.field === "assignee_id") return members.find((m) => String(m.id) === value)?.name || "나간 멤버";
    return value;
  };
  return `${FIELD_LABEL[event.field] || event.field}: ${show(event.old_value)} → ${show(event.new_value)}`;
}
