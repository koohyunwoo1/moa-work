import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";

// 다른 사이트로 튕기지 않게, 우리 사이트 안 주소만 허용
const safeNext = (next) => (next && next.startsWith("/") && !next.startsWith("//") ? next : "/");

export default function AuthPage({ mode }) {
  const { user, setUser } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get("next"));
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  if (user) return <Navigate to={next} replace />;

  const change = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api(isSignup ? "/auth/signup" : "/auth/login", { method: "POST", body: form });
      setUser(data.user);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="brand brand-lg"><img src="/icon.svg" alt="" />모아</div>
        <p className="muted">문서와 할 일을 한곳에 모아요.22</p>
        {isSignup && (
          <label className="field">
            <span>이름</span>
            <input name="name" value={form.name} onChange={change} maxLength={50} autoComplete="name" required />
          </label>
        )}
        <label className="field">
          <span>이메일</span>
          <input name="email" type="email" value={form.email} onChange={change} autoComplete="email" required />
        </label>
        <label className="field">
          <span>비밀번호{isSignup && " (8자 이상)"}</span>
          <input name="password" type="password" value={form.password} onChange={change} minLength={isSignup ? 8 : undefined} autoComplete={isSignup ? "new-password" : "current-password"} required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "잠시만요…" : isSignup ? "가입하기" : "로그인"}</button>
        <p className="muted small center">
          {isSignup ? "이미 계정이 있나요? " : "처음이세요? "}
          <Link to={`${isSignup ? "/login" : "/signup"}${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>{isSignup ? "로그인" : "가입하기"}</Link>
        </p>
      </form>
    </div>
  );
}
