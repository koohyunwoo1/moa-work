# 모아

문서와 할 일을 한곳에 모으는 작업 공간. 노션처럼 문서를 쓰고, 칸반 보드로 이슈를 관리하고, 워크스페이스에 사람을 초대해 같이 쓴다.

## 기능 (1단계)

- **회원가입·로그인** (이메일, 30일 로그인 유지)
- **워크스페이스**: 초대 링크(7일, 끄기 가능), 권한 3단계 — 소유자 / 멤버(읽기·쓰기) / 보기 전용(읽기·댓글)
- **프로젝트·이슈**: 칸반 보드(할 일 → 진행 중 → 검토 → 완료) 끌어다 놓기(휴대폰은 길게 눌러서), 이슈 키(`MOA-12`), 담당자·우선순위·유형·마감일·라벨, 댓글, 변경 기록, 검색·필터
- **문서**: 하위 문서 트리, 블록 편집기(`/` 로 제목·목록·체크박스·코드·표 등), 자동 저장, 동시에 고칠 때 덮어쓰기 방지
- **홈**: 내 할 일(마감 임박 순), 최근 문서, 프로젝트 현황

## 기술

| | |
|---|---|
| 화면 | React 19, Vite, React Router, dnd-kit(끌어다 놓기), BlockNote(블록 편집기) |
| 서버 | Node.js, Express 5, PostgreSQL(pg), JWT(httpOnly 쿠키), bcrypt |
| DB | Neon, PGlite (자동 테스트용 메모리 Postgres) |
| 배포 | Oracle Cloud(주목과 같은 서버), Nginx, PM2, GitHub Actions |

## 로컬에서 실행

`backend/.env.example` 을 `backend/.env` 로 복사하고 Neon 접속 주소와 JWT_SECRET 을 채운 뒤, 터미널 2개:

```bash
# 1) 백엔드
cd backend
npm install
npm run db:migrate     # 테이블 만들기 (이미 있으면 건너뜀)
npm run dev            # http://127.0.0.1:5200

# 2) 화면 (새 터미널)
cd frontend
npm install
npm run dev            # http://localhost:5173
```

## 테스트

```bash
cd backend && npm test      # 메모리 DB 로 API 전체 흐름 확인 (Neon 은 건드리지 않음)
cd frontend && npm run lint && npm run build
```

## 배포

[deploy/README.md](deploy/README.md)
