# 배포 설정 (코드서핑)

`main` 브랜치의 `codesurfing/` 아래가 바뀌면 자체 서버(wook-server, Windows)로 자동 배포된다.

**coteum / krpatcharchive-v2 와 완전히 같은 방식**이다. 서버는 Tailscale 안에만 있고
공인 SSH 포트가 없어서, GitHub Actions 러너가 먼저 tailnet 에 합류한 뒤 SSH 로 들어간다.

```
git push (main, codesurfing/ 변경)
   └→ GitHub Actions
        ├─ 스테이지 검증        ← 풀 수 없는 맵이 있으면 여기서 중단
        ├─ 배포 꾸러미(zip) 생성
        ├─ Tailscale 연결 (OIDC)
        ├─ scp: payload.zip + windows-deploy.ps1
        ├─ ssh: windows-deploy.ps1 실행
        │     ├─ 압축 해제
        │     ├─ Caddy 설정이 바뀌었으면만 리로드
        │     └─ robocopy /MIR → C:/codesurfing/web
        └─ 배포 확인 (실제 주소에 curl)
```

빌드가 없다. 게임이 순수 HTML/CSS/JS라 소스가 곧 배포물이다.

---

## 파일

| 파일 | 역할 |
|------|------|
| `.github/workflows/deploy-codesurfing.yml` | 배포 워크플로우 |
| `codesurfing/scripts/windows-deploy.ps1` | 서버에서 도는 배치 스크립트 |
| `codesurfing/deploy/caddy/codesurfing.caddy` | Caddy 사이트 블록 |

`docs/`, `tools/`, `scripts/`, `deploy/` 는 개발용이라 서버에 올라가지 않는다.

---

## 서버 구조

```
C:\codesurfing\
├── web\              ← 게임. robocopy /MIR 로 통째로 동기화됨
│   ├── index.html
│   └── js\
└── _deploy\          ← 배포 작업 폴더 (payload.zip, stage\)
```

Caddy 설정은 `C:\caddy\codesurfing.caddy` 에 배치되고,
`C:\caddy\Caddyfile` 마지막에 `import codesurfing.caddy` 한 줄이 필요하다.
(coteum, krpatcharchive 와 같은 방식)

---

## 1. 최초 준비 (한 번만)

### 서버

```powershell
New-Item -ItemType Directory -Force -Path C:\codesurfing\web
New-Item -ItemType Directory -Force -Path C:\codesurfing\_deploy
```

`C:\caddy\Caddyfile` 마지막에 추가:
```
import codesurfing.caddy
```

> 첫 배포 때 `codesurfing.caddy` 가 자동으로 `C:\caddy\` 에 복사되고 리로드된다.
> 그 전에 `import` 줄만 먼저 넣어두면 된다. (파일이 없으면 Caddy 가 기동에 실패하므로,
> `import` 줄은 **첫 배포 직전에** 넣는 것이 안전하다)

### DNS

`codesurfing.minwook.net` → 서버로. coteum 과 같은 방식.

> 공유기 80번은 NAS로 가기 때문에 HTTP-01 챌린지가 도달하지 못한다.
> 그래서 caddy 설정에 `disable_http_challenge` 가 들어 있고 TLS-ALPN 으로만 인증서를 받는다.
> **이 설정을 지우면 인증서 발급이 실패한다.**

---

## 2. GitHub 설정

secrets 와 variables 는 **저장소마다 따로** 등록해야 한다. coteum 에 넣어둔 값이
이 저장소에 자동으로 오지 않는다. **coteum 에 등록한 것과 같은 값**을 그대로 넣으면 된다.

### Secrets
리포 → Settings → Secrets and variables → Actions → **Secrets**

| 이름 | 설명 |
|------|------|
| `TS_OAUTH_CLIENT_ID` | Tailscale OAuth 클라이언트 ID |
| `TS_AUDIENCE` | Tailscale OIDC audience |
| `SSH_PRIVATE_KEY` | 서버 접속용 SSH 개인키 |

### Variables
같은 화면 → **Variables**

| 이름 | 값 |
|------|-----|
| `SSH_HOST` | `wook-server` (테일스케일 이름) |
| `SSH_USER` | 서버 SSH 계정 |

`DEPLOY_PATH`(`C:/codesurfing`)와 `SITE`(`https://codesurfing.minwook.net`)는
워크플로우 안에 직접 적혀 있다. 비밀이 아니고 이 프로젝트 고유값이라 변수로 빼지 않았다.

### Tailscale ACL

`tag:ci` 가 서버 22번에 붙을 수 있어야 한다. coteum 배포가 이미 되고 있으면
**이미 열려 있으므로 추가 작업이 없다.**

---

## 3. 첫 배포

1. 이 브랜치를 `main` 에 머지
2. Actions 탭 → "Deploy codesurfing" → 자동 실행 (또는 **Run workflow** 로 수동)
3. `https://codesurfing.minwook.net/` 접속

---

## 알아둘 함정 (전부 coteum 에서 실제로 겪은 것)

| 함정 | 대응 |
|------|------|
| **경로에 역슬래시** | bash → ssh → cmd → PowerShell 을 지나며 한 겹씩 사라져 조용히 다른 경로가 된다. `DEPLOY_PATH` 는 슬래시(`C:/codesurfing`)로 쓴다 |
| **PowerShell 명령의 따옴표** | 서버 기본 셸이 cmd 라 `\| " '` 가 깨진다. UTF-16LE + Base64 로 인코딩해 넘긴다 |
| **ps1 파일 인코딩** | UTF-8 **BOM** 필수. 없으면 PS 5.1 이 CP949 로 읽어 한글이 전부 깨진다 |
| **SSH 키의 CR** | Windows 에서 복사한 키에 `\r` 이 남으면 "invalid format" 으로 거부된다. `tr -d '\r'` 로 지운다 |
| **robocopy 종료 코드** | 0~7 이 정상(1=복사, 2=삭제, 3=둘 다). 8 이상만 실패. 모르면 정상 배포가 실패로 잡힌다 |
| **Caddy 매번 리로드** | 다른 도메인까지 같이 흔든다. 설정 해시가 바뀌었을 때만 리로드한다 |
| **200 만 확인** | Caddy 기본 페이지가 떠도 통과한다. 배포 확인에서 `id="grid"` 문자열까지 본다 |

---

## 캐시 정책

게임 파일에 해시가 없다(번들러를 쓰지 않는다). 캐시를 걸면 고친 내용이 반영되지 않으므로
`no-cache` 로 둔다. 파일이 작아서 매번 받아도 부담이 없다.

나중에 번들러를 도입해 파일명에 해시가 붙으면, 그때 `/assets/*` 를 영구 캐시로 분리한다.

---

## 랭킹 API 를 붙일 때

`codesurfing.caddy` 에 주석으로 자리를 만들어뒀다:

```caddyfile
handle /api/* {
    reverse_proxy 127.0.0.1:3302
}
```

포트는 3302 를 잡아뒀다 (3000=krpatcharchive-v2, 3301=coteum 이 이미 쓰는 중).

**게임과 API 가 같은 도메인이라 CORS 설정이 필요 없다.** 이게 GitHub Pages 에
게임을 두는 것보다 나은 점이다.

DB 비밀번호 같은 서버 전용 설정은 배포 경로(`C:\codesurfing\web`) **밖에** 둬야 한다.
`robocopy /MIR` 이 매 배포마다 그 안을 저장소와 똑같이 맞추기 때문에 안에 두면 지워진다.
