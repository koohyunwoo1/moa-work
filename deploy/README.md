# 모아 배포 가이드

주목과 **같은 오라클 서버**에 올린다. 서버 구성:

```
moa-work.duckdns.org ─→ Nginx ─┬─ /var/www/moa      (화면: GitHub Actions 가 빌드해서 보내 줌)
                               └─ /api → 127.0.0.1:5200 (PM2: moa-api) ─→ Neon (moa DB)
jumok.duckdns.org    ─→ Nginx ─── (주목, 그대로)
```

---

## 1. 데이터베이스 만들기 (Neon)

주목 DB 와 섞이지 않게 **모아 전용 DB** 를 만든다.

1. https://console.neon.tech → 주목 프로젝트 → **Databases → New Database** → 이름 `moa`
   (또는 프로젝트를 새로 만들어도 됨)
2. **Connection string** 에서 Database 를 `moa` 로 바꾸고 주소를 복사해 둔다

## 2. GitHub 저장소

1. GitHub 저장소: https://github.com/koohyunwoo1/moa-work
2. 내 PC 에서 첫 커밋 후 푸시 (기본 브랜치 `main`)

> 비공개 저장소로 만들면 서버가 `git pull` 할 때 읽기 권한이 필요하다 (아래 7번 참고).

## 3. 서버 준비 (서버에서, 처음 한 번)

```bash
cd ~
git clone https://github.com/koohyunwoo1/moa-work.git ~/moa
cd moa
cp deploy/env.production.example backend/.env
nano backend/.env      # DATABASE_URL, JWT_SECRET 채우기
```

JWT_SECRET 만들기:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

백엔드 첫 실행 (화면은 CI/CD 가 처음 배포할 때 들어온다):

```bash
bash deploy/deploy.sh
pm2 list               # moa-api 가 online 이면 OK
```

## 4. Nginx

```bash
sudo cp ~/moa/deploy/nginx/moa.conf /etc/nginx/sites-available/moa
sudo sed -i 's/YOUR_DOMAIN/moa-work.duckdns.org/' /etc/nginx/sites-available/moa
sudo ln -s /etc/nginx/sites-available/moa /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

## 5. HTTPS

```bash
sudo certbot --nginx -d moa-work.duckdns.org
```

## 6. CI/CD (main 에 푸시하면 자동 배포)

### 6-1. 배포 전용 SSH 키 만들기 (내 PC, PowerShell)

주목 키와 **따로** 만든다. 이 키는 서버에서 `deploy.sh` 실행만 할 수 있게 묶는다.

```powershell
ssh-keygen -t ed25519 -f "$HOME\.ssh\moa_deploy" -N '""' -C "moa-deploy"
Get-Content "$HOME\.ssh\moa_deploy.pub"     # 공개키 (서버에 등록)
```

### 6-2. 서버에 공개키 등록 (서버)

```bash
nano ~/.ssh/authorized_keys
```

맨 아래에 **한 줄로** 추가 (`ssh-ed25519 AAAA...` 부분은 위에서 본 공개키):

```
command="cd ~/moa && bash deploy/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... moa-deploy
```

> 기존 줄(내 접속 키, 주목 배포 키)은 **절대 지우지 말 것**.

### 6-3. GitHub 에 등록

저장소 → **Settings → Secrets and variables → Actions**

| 종류 | 이름 | 값 |
|---|---|---|
| Secret | `SSH_HOST` | 서버 공인 IP (주목과 같음) |
| Secret | `SSH_USER` | `ubuntu` |
| Secret | `SSH_PRIVATE_KEY` | `moa_deploy` 파일 내용 전체 (`-----BEGIN` ~ `END-----`) |
| Secret | `SSH_KNOWN_HOSTS` | 주목 저장소에 넣은 값과 같음 (`ssh-keyscan 서버IP` 결과 한 줄) |
| Variable | `DEPLOY_ENABLED` | `true` |

`DEPLOY_ENABLED` 가 없으면 Actions 는 **검사만** 하고 배포는 건너뛴다 (서버 준비 전에 푸시해도 안전).

### 6-4. 확인

main 에 푸시 → GitHub **Actions** 탭에서 `검사` → `서버 배포` 가 초록색이면 끝.
https://moa-work.duckdns.org 접속.

## 7. 비공개 저장소라면

서버가 GitHub 에서 코드를 받을 수 있게 **읽기 전용 Deploy key** 를 등록한다.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/moa_github -N "" -C "moa-server-read"
cat ~/.ssh/moa_github.pub
```

GitHub 저장소 → Settings → **Deploy keys → Add** (Allow write access 체크 **안 함**). 그다음:

```bash
cat >> ~/.ssh/config <<'CFG'
Host github-moa
  HostName github.com
  IdentityFile ~/.ssh/moa_github
CFG
git clone git@github-moa:koohyunwoo1/moa-work.git ~/moa
```

---

## 자주 쓰는 명령 (서버)

```bash
pm2 list                          # 주목·모아 상태
pm2 logs moa-api --lines 50       # 모아 로그
pm2 restart moa-api               # 모아만 재시작
free -h                           # 메모리
```
