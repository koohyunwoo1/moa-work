// 백엔드 호출. 로그인은 httpOnly 쿠키라 따로 토큰을 다루지 않는다
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 내용 없는 응답
  }
  if (!res.ok) throw new ApiError(res.status, data?.message || "요청에 실패했어요.");
  return data;
}

export const errorText = (err) => (err instanceof ApiError ? err.message : "알 수 없는 오류가 생겼어요.");
