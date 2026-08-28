# 서버 작업 지시서 (우꼼게임즈 최초 설정)

> **이 서버에는 운영 중인 서비스가 여러 개 있다.** 게임 사이트는 새로 얹는 것이고,
> 기존 서비스(coteum, krpatcharchive 등)는 하나도 건드리지 않는다.
> 아래 순서와 금지사항을 그대로 지킬 것.
>
> 대상: `wook-server` (Windows) / 작업 위치: 로컬 세션 (Tailscale 접속)

---

## 무엇을 만드는가

```
game.minwook.net/                    게임 목록 프론트 (나중에 만듦)
game.minwook.net/coding-surfing/     코드서핑  ← 이번에 올리는 것
game.minwook.net/<다음게임>/          앞으로 추가될 게임들
```

서버 폴더:
```
C:\wooggomgames\
├── _deploy\                 배포 작업 폴더
│   └── coding-surfing\
└── web\                     ← Caddy 의 root
    ├── index.html           게임 목록 (나중에)
    └── coding-surfing\      ← 배포가 채우는 곳
```

**Caddy 설정은 한 번만 한다.** `web\` 아래 폴더가 곧 URL 경로가 되므로,
**게임을 추가할 때 Caddy 를 다시 건드릴 일이 없다.**

---

## 🚫 절대 하지 말 것

| 금지 | 이유 |
|------|------|
| **서버 재시작** | 운영 중인 서비스가 전부 끊긴다. 이 작업에는 재시작이 필요 없다 |
| **Caddyfile 에 `import` 줄 먼저 넣기** | 대상 파일이 없으면 설정 검증이 실패한다. 그 상태로 Caddy 가 재시작되면 **coteum·krpatcharchive 포함 모든 사이트가 죽는다.** 반드시 파일부터 만들고 import 를 넣는다 |
| **`caddy stop` / 서비스 중지** | 그동안 모든 사이트가 죽는다. `reload` 는 무중단이라 안전하다 |
| **`caddy reload` 를 validate 없이 실행** | 잘못된 설정이 그대로 올라간다. 항상 `validate` 를 먼저 통과시킨다 |
| **기존 `.caddy` 파일 수정** | `coteum.caddy`, `krpatcharchive*.caddy` 등은 손대지 않는다 |
| **이미 쓰는 포트 사용** | 3000(krpatcharchive-v2), 3301(coteum) 은 사용 중. 게임 API 는 **3302** 를 쓴다 (지금은 API 가 없어 예약만) |

**허용**: `caddy validate`, `caddy reload` (무중단), 새 폴더 생성, 새 파일 추가.

---

## 0단계. 현재 상태 파악 (읽기 전용)

**아무것도 바꾸지 않는다.** 지금 뭐가 돌고 있는지 확인하고, 그 결과를 보고 다음으로 간다.

```powershell
# ── Caddy 설정 구조 ──────────────────────────
Get-Content C:\caddy\Caddyfile
Get-ChildItem C:\caddy\*.caddy | Select-Object Name, Length, LastWriteTime

# ── 현재 설정이 유효한지 (작업 전 기준점) ────
# 작업 전에 이미 실패한다면 이 작업과 무관한 문제다. 먼저 원인을 찾을 것.
cd C:\caddy
.\caddy.exe validate --config C:\caddy\Caddyfile --adapter caddyfile

# ── 쓰이고 있는 포트 ─────────────────────────
Get-NetTCPConnection -State Listen |
  Where-Object { $_.LocalPort -in 80,443,3000,3301,3302 } |
  Select-Object LocalAddress, LocalPort, OwningProcess | Sort-Object LocalPort

# ── 운영 중인 예약 작업 ──────────────────────
Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' } |
  Select-Object TaskName, State

# ── 이미 작업돼 있는지 ───────────────────────
Test-Path C:\wooggomgames
Test-Path C:\caddy\game.caddy
```

### 확인할 것

- [ ] `caddy validate` 가 **작업 전에 통과**하는가 → 통과해야 다음 단계로
- [ ] `3302` 포트가 비어 있는가
- [ ] `C:\wooggomgames`, `C:\caddy\game.caddy` 가 **없는가** (있으면 이미 작업된 것)
- [ ] `Caddyfile` 의 기존 `import` 줄 형식 (뒤에서 같은 형식으로 추가)

---

## 1단계. 백업

```powershell
Copy-Item C:\caddy\Caddyfile "C:\caddy\Caddyfile.bak-$(Get-Date -Format yyyyMMdd-HHmmss)"
Get-ChildItem C:\caddy\Caddyfile.bak-*
```

무슨 일이 생기면 이 파일을 되돌리고 `caddy reload` 하면 원상복구된다.

---

## 2단계. DNS (Caddy 보다 먼저)

`game.minwook.net` → 서버로. **coteum.minwook.net 과 똑같이** 설정한다.

```powershell
Resolve-DnsName game.minwook.net
```

> **DNS 를 먼저 하는 이유**: Caddy 는 사이트 블록이 올라오는 즉시 인증서를 받으려 한다.
> DNS 가 없으면 발급이 실패하고 재시도를 반복하며 로그가 지저분해진다.
> 사이트가 죽지는 않지만, 순서를 지키면 겪지 않아도 될 일이다.

---

## 3단계. 폴더 만들기

```powershell
New-Item -ItemType Directory -Force -Path C:\wooggomgames\web\coding-surfing
New-Item -ItemType Directory -Force -Path C:\wooggomgames\_deploy\coding-surfing
Get-ChildItem C:\wooggomgames -Recurse -Directory
```

기존 서비스와 완전히 분리된 새 경로다. 다른 폴더는 건드리지 않는다.

---

## 4단계. Caddy 설정 ⚠️ 순서 중요

**반드시 이 순서로.** 파일 → import → validate → reload.

### 4-1. 설정 파일 먼저 놓는다

저장소의 `codesurfing/deploy/caddy/game.caddy` 를 `C:\caddy\game.caddy` 로 복사.

```powershell
Copy-Item <저장소>\codesurfing\deploy\caddy\game.caddy C:\caddy\game.caddy
Get-Content C:\caddy\game.caddy
```

이 시점에는 `Caddyfile` 이 이 파일을 부르지 않으므로 **아무 영향이 없다.**

### 4-2. 그 다음에 import 를 넣는다

`C:\caddy\Caddyfile` **맨 끝**에 한 줄 추가:

```
import game.caddy
```

> 기존 import 줄들과 같은 형식으로 맞출 것 (0단계에서 확인한 형식).

### 4-3. 검증 — 여기서 반드시 통과해야 한다

```powershell
cd C:\caddy
.\caddy.exe validate --config C:\caddy\Caddyfile --adapter caddyfile
```

**실패하면 즉시 중단하고 되돌린다:**
```powershell
Copy-Item C:\caddy\Caddyfile.bak-<시각> C:\caddy\Caddyfile -Force
.\caddy.exe validate --config C:\caddy\Caddyfile --adapter caddyfile
```
아직 `reload` 를 하지 않았으므로 **운영 중인 사이트는 영향받지 않은 상태다.**

### 4-4. 반영 (무중단)

```powershell
cd C:\caddy
.\caddy.exe reload --config C:\caddy\Caddyfile --adapter caddyfile
```

`reload` 는 기존 연결을 끊지 않는다. 재시작이 아니다.

### 4-5. 기존 사이트가 멀쩡한지 즉시 확인 ← 가장 중요

```powershell
# 코드서핑보다 이게 먼저다. 기존 서비스가 우선.
curl.exe -sS -o NUL -w "coteum       %{http_code}`n" https://coteum.minwook.net/
curl.exe -sS -o NUL -w "coteum api   %{http_code}`n" https://coteum.minwook.net/api/health
curl.exe -sS -o NUL -w "game         %{http_code}`n" https://game.minwook.net/
```

- 기존 사이트가 **200 이 아니면** → 즉시 백업 되돌리고 `reload`
- `game.minwook.net` 은 아직 파일이 없어서 **404 가 정상** (다음 단계에서 채운다)

---

## 5단계. 배포용 SSH 키

coteum 배포가 이미 돌고 있다면 **서버 쪽 작업은 없다.** 같은 키를 그대로 쓴다.

```powershell
Get-Content $env:USERPROFILE\.ssh\authorized_keys
```

coteum 배포에 쓰는 공개키가 이미 있으면 그대로 두고 6단계로.

---

## 6단계. GitHub 설정 (서버 아님, 웹)

secrets 와 variables 는 **저장소마다 따로** 등록해야 한다.
coteum 에 넣은 값이 자동으로 오지 않는다. **같은 값을 그대로** 넣는다.

`michinid/michinid.github.io` → Settings → Secrets and variables → Actions

**Secrets**
| 이름 | 값 |
|------|-----|
| `TS_OAUTH_CLIENT_ID` | coteum 과 동일 |
| `TS_AUDIENCE` | coteum 과 동일 |
| `SSH_PRIVATE_KEY` | coteum 과 동일 |

**Variables**
| 이름 | 값 |
|------|-----|
| `SSH_HOST` | coteum 과 동일 (`wook-server`) |
| `SSH_USER` | coteum 과 동일 |

---

## 7단계. 첫 배포

1. 브랜치를 `main` 에 머지
2. Actions → **Deploy codesurfing** 실행
3. 로그 확인: 스테이지 검증 → 화면 연결 검증 → Tailscale → `coding-surfing 배포 완료` → HTTP 200

배포 스크립트는 `C:\wooggomgames\web\coding-surfing` 에만 쓴다.
Caddy 설정도, 다른 게임 폴더도 건드리지 않는다.

### 배포 후 최종 확인

```powershell
curl.exe -sS -o NUL -w "coding-surfing %{http_code}`n" https://game.minwook.net/coding-surfing/
curl.exe -sS -o NUL -w "coteum         %{http_code}`n" https://coteum.minwook.net/
Get-ChildItem C:\wooggomgames\web\coding-surfing -Recurse | Select-Object FullName
```

---

## 게임을 하나 더 추가할 때

**서버 작업이 거의 없다.**

1. `C:\wooggomgames\web\<게임>` 폴더 생성 (배포 스크립트가 알아서 만들기도 한다)
2. 워크플로우 파일을 복사해서 `GAME` 과 `paths` 만 변경
3. 끝. **Caddy 는 건드리지 않는다**

`web\` 아래 폴더가 곧 URL 경로가 되기 때문이다.

---

## 문제가 생기면

### 기존 사이트가 죽었다
```powershell
cd C:\caddy
Copy-Item C:\caddy\Caddyfile.bak-<시각> C:\caddy\Caddyfile -Force
.\caddy.exe validate --config C:\caddy\Caddyfile --adapter caddyfile
.\caddy.exe reload --config C:\caddy\Caddyfile --adapter caddyfile
```
**서버를 재시작하지 말 것.** `reload` 로 해결된다.

### 인증서가 안 나온다
DNS 가 서버를 가리키는지 먼저 확인. 공유기 80번이 NAS 로 가기 때문에
HTTP-01 챌린지가 도달하지 못한다. 그래서 `game.caddy` 에
`disable_http_challenge` 가 들어 있고 TLS-ALPN 으로만 발급받는다.
**이 설정을 지우면 발급이 실패한다.**

### 배포는 성공인데 404
`C:\wooggomgames\web\coding-surfing\index.html` 이 실제로 있는지,
`game.caddy` 의 `root`(`C:/wooggomgames/web`)와 맞는지 확인.

---

## 요약 체크리스트

```
[ ] 0. 현재 상태 파악 — validate 가 작업 전에 통과하는지 확인
[ ] 1. Caddyfile 백업
[ ] 2. DNS 설정 (game.minwook.net)
[ ] 3. C:\wooggomgames\web\coding-surfing, _deploy\coding-surfing 생성
[ ] 4. game.caddy 배치 → import 추가 → validate → reload
[ ]    4-5. 기존 사이트 200 확인  ← 가장 중요
[ ] 5. SSH 키 확인 (coteum 과 공용이면 작업 없음)
[ ] 6. GitHub secrets / variables 등록
[ ] 7. main 머지 후 첫 배포 + 최종 확인
```

각 단계마다 확인이 통과해야 다음으로 넘어간다. 특히 **4-3(validate)** 과
**4-5(기존 사이트 확인)** 에서 이상이 있으면 진행하지 말고 되돌릴 것.
