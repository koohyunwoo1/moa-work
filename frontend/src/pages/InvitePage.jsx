import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, errorText } from "../lib/api.js";
import { useAuth } from "../lib/auth.jsx";
import { ROLE_LABEL } from "../lib/constants.js";

export default function InvitePage() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/invites/${encodeURIComponent(token)}`)
      .then((data) => setInvite(data.invite))
      .catch((err) => setError(errorText(err)));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    try {
      const data = await api(`/invites/${encodeURIComponent(token)}/accept`, { method: "POST" });
      navigate(`/w/${data.workspaceId}`, { replace: true });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const here = encodeURIComponent(`/invite/${token}`);
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand brand-lg"><img src="/icon.svg" alt="" />모아</div>
        {error && <p className="form-error">{error}</p>}
        {!invite && !error && <p className="muted">초대 확인 중…</p>}
        {invite && (
          <>
            <h1 className="invite-title"><b>{invite.workspaceName}</b>에 초대받았어요</h1>
            <p className="muted">{ROLE_LABEL[invite.role]} 권한으로 참여해요.</p>
            {user ? (
              <button className="btn btn-primary btn-block" onClick={accept} disabled={busy}>{busy ? "참여하는 중…" : `${user.name}(으)로 참여하기`}</button>
            ) : (
              <>
                <Link className="btn btn-primary btn-block" to={`/signup?next=${here}`}>가입하고 참여하기</Link>
                <Link className="btn btn-block" to={`/login?next=${here}`}>이미 계정이 있어요</Link>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
