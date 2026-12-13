-- 모아 스키마. npm run db:migrate 로 적용 (여러 번 실행해도 안전)

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  name          VARCHAR(50)  NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100),               -- 소셜 로그인만 쓰는 계정은 NULL
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 워크스페이스: 문서와 프로젝트를 같이 공유하는 단위
CREATE TABLE IF NOT EXISTS workspaces (
  id         BIGSERIAL PRIMARY KEY,
  name       VARCHAR(60) NOT NULL,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 권한: owner(설정·멤버 관리) / member(읽기·쓰기) / viewer(읽기 + 댓글)
CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         VARCHAR(10) NOT NULL CHECK (role IN ('owner', 'member', 'viewer')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS workspace_members_user_idx ON workspace_members (user_id);

-- 초대 링크 (토큰은 해시만 저장 → DB 가 새도 링크를 만들 수 없음)
CREATE TABLE IF NOT EXISTS workspace_invites (
  id           BIGSERIAL PRIMARY KEY,
  workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  token_hash   CHAR(64) NOT NULL UNIQUE,
  role         VARCHAR(10) NOT NULL CHECK (role IN ('member', 'viewer')),
  created_by   BIGINT REFERENCES users(id) ON DELETE SET NULL,
  expires_at   TIMESTAMPTZ NOT NULL,
  revoked_at   TIMESTAMPTZ,
  use_count    INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id           BIGSERIAL PRIMARY KEY,
  workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  key          VARCHAR(10) NOT NULL,          -- 이슈 번호 앞에 붙는 이름 (예: MOA → MOA-12)
  name         VARCHAR(80) NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  next_number  INT NOT NULL DEFAULT 1,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, key)
);

CREATE TABLE IF NOT EXISTS issues (
  id           BIGSERIAL PRIMARY KEY,
  project_id   BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number       INT NOT NULL,
  title        VARCHAR(200) NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  status       VARCHAR(12) NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority     VARCHAR(8)  NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  type         VARCHAR(8)  NOT NULL DEFAULT 'task' CHECK (type IN ('task', 'bug', 'story')),
  assignee_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reporter_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  due_date     DATE,
  labels       TEXT[] NOT NULL DEFAULT '{}',
  position     DOUBLE PRECISION NOT NULL,     -- 같은 칸 안에서의 순서 (작을수록 위)
  completed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, number)
);
CREATE INDEX IF NOT EXISTS issues_board_idx ON issues (project_id, status, position);
CREATE INDEX IF NOT EXISTS issues_assignee_idx ON issues (assignee_id) WHERE assignee_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS issue_comments (
  id         BIGSERIAL PRIMARY KEY,
  issue_id   BIGINT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  author_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS issue_comments_issue_idx ON issue_comments (issue_id, created_at);

-- 변경 기록 (누가 언제 무엇을 바꿨는지)
CREATE TABLE IF NOT EXISTS issue_events (
  id         BIGSERIAL PRIMARY KEY,
  issue_id   BIGINT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  actor_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
  field      VARCHAR(20) NOT NULL,           -- created / status / title / priority ...
  old_value  TEXT,
  new_value  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS issue_events_issue_idx ON issue_events (issue_id, created_at);

-- 문서 (트리 구조). content 는 블록 편집기의 JSON
CREATE TABLE IF NOT EXISTS pages (
  id           BIGSERIAL PRIMARY KEY,
  workspace_id BIGINT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  parent_id    BIGINT REFERENCES pages(id) ON DELETE CASCADE,
  title        VARCHAR(200) NOT NULL DEFAULT '',
  icon         VARCHAR(16)  NOT NULL DEFAULT '',
  content      JSONB NOT NULL DEFAULT '[]',
  position     DOUBLE PRECISION NOT NULL,
  version      INT NOT NULL DEFAULT 1,        -- 동시에 고칠 때 덮어쓰기 방지
  created_by   BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_by   BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS pages_tree_idx ON pages (workspace_id, parent_id, position);
