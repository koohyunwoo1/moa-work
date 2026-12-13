const pad = (n) => String(n).padStart(2, "0");

export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 마감일 표시: 지남 / 오늘 / D-3 / 12월 20일
export function dueInfo(ymd) {
  if (!ymd) return null;
  const today = new Date(todayYmd());
  const due = new Date(ymd);
  const days = Math.round((due - today) / 86400000);
  const [, m, d] = ymd.split("-").map(Number);
  if (days < 0) return { text: `${-days}일 지남`, tone: "late" };
  if (days === 0) return { text: "오늘 마감", tone: "soon" };
  if (days <= 3) return { text: `D-${days}`, tone: "soon" };
  return { text: `${m}월 ${d}일`, tone: "normal" };
}

export function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "방금";
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`;
  const d = new Date(iso);
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}
