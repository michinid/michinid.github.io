# 배포 (코드서핑)

`main` 의 `codesurfing/` 아래가 바뀌면 자체 서버로 자동 배포된다.

- **최초 서버 설정**은 [`SERVER_SETUP.md`](./SERVER_SETUP.md) 참고 (한 번만 하는 작업)
- 이 문서는 **배포가 어떻게 도는지**와 **고칠 때 알아야 할 것**을 다룬다

**coteum / krpatcharchive-v2 와 같은 방식**이다. 서버는 Tailscale 안에만 있고
공인 SSH 포트가 없어서, GitHub Actions 러너가 먼저 tailnet 에 합류한 뒤 SSH 로 들어간다.

---

## 흐름

```
git push (main, codesurfing/ 변경)
   └→ GitHub Actions
        ├─ 스테이지 검증        ← 풀 수 없는 맵이 있으면 여기서 중단
        ├─ 화면 연결 검증        ← id 오타 등
        ├─ 배포 꾸러미(zip)
        ├─ Tailscale 연결 (OIDC)
        ├─ scp: payload.zip + windows-deploy.ps1
        ├─ ssh: windows-deploy.ps1 실행
        │     ├─ 압축 해제
        │     └─ robocopy /MIR → C:\wooggomgames\web\coding-surfing
        └─ 배포 확인 (실제 주소에 curl)
```

빌드가 없다. 게임이 순수 HTML/CSS/JS라 소스가 곧 배포물이다.

---

## 이름 대응 (헷갈리기 쉬움)

| | 값 |
|---|---|
| 저장소 폴더 | `codesurfing/` |
| 서버 폴더 · URL 경로 | `coding-surfing` |
| 서비스 주소 | `https://game.minwook.net/coding-surfing/` |
| 서버 루트 | `C:\wooggomgames\` |

**저장소 폴더와 서비스 경로가 다른 것은 의도한 것이다.** 한쪽만 보고 맞추지 말 것.
서비스 경로는 워크플로우의 `GAME` 환경변수 하나로 정해진다.

---

## 파일

| 파일 | 역할 |
|------|------|
| `.github/workflows/deploy-codesurfing.yml` | 배포 워크플로우 |
| `codesurfing/scripts/windows-deploy.ps1` | 서버에서 도는 배치 스크립트 |
| `codesurfing/deploy/caddy/game.caddy` | Caddy 설정 (**배포에 포함되지 않음**, 최초 1회 수동) |
| `codesurfing/tools/verify-stages.js` | 스테이지 검증 |
| `codesurfing/tools/verify-ui.js` | 화면 연결 검증 |

`docs/`, `tools/`, `scripts/`, `deploy/` 는 서버에 올라가지 않는다.

### Caddy 설정을 배포에 넣지 않는 이유

게임이 여러 개가 될 예정이다. `game.caddy` 는 게임 전체가 공용으로 쓰는 파일이라,
각 게임의 배포가 이걸 덮어쓰면 서로 충돌한다. 최초에 한 번만 손으로 배치한다.

대신 **게임을 추가할 때 Caddy 를 건드릴 필요가 없다.** `C:\wooggomgames\web\` 아래
폴더가 곧 URL 경로가 되기 때문이다.

---

## 배포 전 검사

빌드가 없어서 이 두 개가 유일한 자동 검사다. 로컬에서도 같은 명령으로 돌려볼 수 있다.

```bash
node codesurfing/tools/verify-stages.js   # 스테이지가 실제로 풀리는지
node codesurfing/tools/verify-ui.js       # game.js 가 찾는 요소가 있는지
```

**`verify-stages.js` 는 길이만 재지 않는다.** 최적 블록 순서를 실제로 만들어서
시뮬레이터로 다시 돌려보고 클리어되는지 확인한다. 그래야 화면에 표시되는
"최적 N블록"이 진짜 달성 가능한 값이라고 말할 수 있다.

> 스테이지를 추가하거나 맵을 고치면 반드시 돌려볼 것. 손으로 최적 블록 수를 세면 틀린다.
> (실제로 Stage 9 가 Stage 10 보다 어려운 난이도 역전이 이걸로 잡혔다)

---

## 알아둘 함정 (전부 coteum 에서 실제로 겪은 것)

| 함정 | 대응 |
|------|------|
| **경로에 역슬래시** | bash → ssh → cmd → PowerShell 을 지나며 한 겹씩 사라져 조용히 다른 경로가 된다. `ROOT` 는 슬래시(`C:/wooggomgames`)로 쓴다 |
| **PowerShell 명령의 따옴표** | 서버 기본 셸이 cmd 라 `\| " '` 가 깨진다. UTF-16LE + Base64 로 인코딩해 넘긴다 |
| **ps1 파일 인코딩** | UTF-8 **BOM** 필수. 없으면 PS 5.1 이 CP949 로 읽어 한글이 전부 깨진다. **이 파일을 편집하면 BOM 이 남아 있는지 확인할 것** |
| **SSH 키의 CR** | Windows 에서 복사한 키에 `\r` 이 남으면 "invalid format" 으로 거부된다. `tr -d '\r'` 로 지운다 |
| **robocopy 종료 코드** | 0~7 이 정상(1=복사, 2=삭제, 3=둘 다). 8 이상만 실패. 모르면 정상 배포가 실패로 잡힌다 |
| **`/MIR` 의 위험** | 대상을 소스와 똑같이 맞춘다. 꾸러미가 비면 서비스 파일을 전부 지운다. 그래서 배포 스크립트가 파일 개수를 먼저 확인한다 |
| **200 만 확인** | 다른 페이지가 떠도 통과한다. 배포 확인에서 `id="stage-grid"` 문자열까지 본다 |

---

## 캐시

게임 파일에 해시가 없다(번들러를 쓰지 않는다). 캐시를 걸면 고친 내용이 반영되지 않으므로
`no-cache` 로 둔다. 파일이 작아서 매번 받아도 부담이 없다.

나중에 번들러를 도입해 파일명에 해시가 붙으면, 그때 `/<게임>/assets/*` 를 영구 캐시로 분리한다.

---

## 랭킹 API 를 붙일 때

`game.caddy` 에 주석으로 자리를 만들어뒀다:

```caddyfile
handle /api/* {
    reverse_proxy 127.0.0.1:3302
}
```

포트 3302 를 잡아뒀다 (3000=krpatcharchive-v2, 3301=coteum 이 사용 중).

**게임과 API 가 같은 도메인이라 CORS 설정이 필요 없다.**

붙이는 순서:
1. 서버에 API 를 올리고 3302 에서 뜨는지 확인
2. `game.caddy` 의 주석을 풀고 → `caddy validate` → `caddy reload`
3. `js/storage.js` 의 함수 본문을 `fetch` 로 교체
   (호출하는 쪽은 이미 전부 `async` 라 고칠 필요가 없다)

DB 비밀번호 같은 서버 전용 설정은 배포 경로(`C:\wooggomgames\web\coding-surfing`)
**밖에** 둬야 한다. `robocopy /MIR` 이 매 배포마다 그 안을 저장소와 똑같이 맞추기 때문이다.
