import { PRIORITY_LABEL, TYPE_LABEL } from "../lib/constants.js";
import { dueInfo } from "../lib/format.js";

const TYPE_ICON = { task: "✓", bug: "🐞", story: "📗" };

export default function IssueCard({ issue, onOpen, dragging }) {
  const due = issue.status === "done" ? null : dueInfo(issue.due_date);
  return (
    <div className={`issue-card ${dragging ? "dragging" : ""}`} onClick={() => onOpen?.(issue.id)} role="button" tabIndex={-1}>
      <div className="issue-card-title">{issue.title}</div>
      {issue.labels.length > 0 && (
        <div className="labels">
          {issue.labels.map((l) => <span key={l} className="label">{l}</span>)}
        </div>
      )}
      <div className="issue-card-meta">
        <span title={TYPE_LABEL[issue.type]}>{TYPE_ICON[issue.type]}</span>
        <span className="issue-key">{issue.project_key}-{issue.number}</span>
        <span className={`prio prio-${issue.priority}`} title={`우선순위: ${PRIORITY_LABEL[issue.priority]}`}>{PRIORITY_LABEL[issue.priority]}</span>
        <span className="grow" />
        {due && <span className={`due due-${due.tone}`}>{due.text}</span>}
        {issue.assignee_name && <span className="avatar" title={issue.assignee_name}>{issue.assignee_name.slice(0, 1)}</span>}
      </div>
    </div>
  );
}
