import { useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { useWorkspace } from "./WorkspaceLayout.jsx";

// 사이드바 문서 트리: 펼치기/접기 + 하위 문서 추가
export default function PageTree() {
  const { wid, pages, editable, newPage } = useWorkspace();
  const [open, setOpen] = useState(() => new Set());

  const children = useMemo(() => {
    const map = new Map();
    for (const p of pages) {
      const key = p.parent_id ?? "root";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    }
    for (const list of map.values()) list.sort((a, b) => a.position - b.position);
    return map;
  }, [pages]);

  const toggle = (id) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const render = (parentKey, depth) =>
    (children.get(parentKey) || []).map((page) => {
      const kids = children.get(page.id) || [];
      const expanded = open.has(page.id);
      return (
        <div key={page.id}>
          <div className="tree-row" style={{ paddingLeft: 4 + depth * 14 }}>
            <button className={`tree-toggle ${kids.length ? "" : "invisible"}`} onClick={() => toggle(page.id)} aria-label={expanded ? "접기" : "펼치기"}>
              {expanded ? "▾" : "▸"}
            </button>
            <NavLink to={`/w/${wid}/d/${page.id}`} className="side-item grow">
              <span>{page.icon || "📄"}</span>
              <span className="grow ellipsis">{page.title || "제목 없음"}</span>
            </NavLink>
            {editable && (
              <button
                className="icon-btn tree-add"
                onClick={() => {
                  setOpen((prev) => new Set(prev).add(page.id));
                  newPage(page.id);
                }}
                title="하위 문서 추가"
                aria-label="하위 문서 추가"
              >
                ＋
              </button>
            )}
          </div>
          {expanded && render(page.id, depth + 1)}
        </div>
      );
    });

  if (pages.length === 0) return <p className="side-empty">아직 문서가 없어요</p>;
  return <div className="tree">{render("root", 0)}</div>;
}
