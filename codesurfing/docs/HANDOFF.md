# 인수인계 문서 (코드서핑)

> 이 문서는 **원격(웹) 세션에서 로컬 세션으로 작업을 넘기기 위한** 문서입니다.
> 로컬 세션은 이 문서와 `GAME_DESIGN.md` 두 개만 읽으면 맥락이 다 붙습니다.
>
> 최종 갱신: 2026-08-28 / 브랜치 `claude/block-coding-game-design-efwu53` / PR #1

---

## 1. 이 프로젝트가 뭔가

게임을 좋아하는 중3 **김준**이 "저 캐릭터는 어떻게 움직이는 거지?"라는 호기심에서
출발해, 게임 속 상황을 **한글 블록 코딩**으로 재현하며 게임 개발자로 성장하는
세로형 모바일 게임. 게임명은 **코드서핑**.

- 최종 목표: 구글 플레이스토어 등록
- 개발 전략: **웹에서 100% 구현** → Capacitor로 APK 래핑 (매번 APK 뽑는 게 번거로워서)
- 상세 기획은 [`GAME_DESIGN.md`](./GAME_DESIGN.md) 참고

---

## 2. 확정된 것 (다시 논의하지 말 것)

| 항목 | 결정 |
|------|------|
| 게임명 | **코드서핑** (검색 결과 동명 게임 없음 확인함) |
| 주인공 | **김준**, 중학교 3학년, 안경 쓴 마르고 작은 체구 |
| 성격 | 극T. 비효율을 못 참는 완벽주의자 |
| 블록 언어 | **전부 한글**. `if`/`for` 안 씀 → "만약에", "여기부터 여기까지 N번 반복" |
| 랭킹 기준 | 1순위 최소 블록 수, 2순위 최소 시간 |
| 성장 시스템 | 레벨 해금 = 호칭 변화 (게임 오타쿠 → ... → 게임 개발자) |
| 장르 진행 | 퍼즐 → 팩맨류 → 플랫포머 → 미로 → 슈팅 → RPG |
| 기술 | 빌드 도구 없는 순수 HTML/CSS/JS (기존 리포의 vwcalc와 같은 방식) |

**장르별 로직을 전부 구현하지 않는다.** 각 장르에서 스테이지로 만들기 좋은
핵심 로직 1~2개만 뽑아 쓴다. (실제로 그 게임을 만드는 게 아니므로)

---

## 3. 현재 코드 상태

```
codesurfing/
├── index.html              ✅ 로비 + 게임 화면
├── js/
│   ├── stages.js           ✅ Stage 1~10 데이터
│   ├── engine.js           ✅ 시뮬레이션 규칙 (화면·검증 도구 공용)
│   ├── storage.js          ✅ 저장 계층 (서버 교체 가능하게 설계)
│   └── game.js             ✅ 화면과 조작
├── tools/
│   ├── verify-stages.js    ✅ 스테이지 검증
│   └── verify-ui.js        ✅ 화면 연결 검증
├── scripts/
│   └── windows-deploy.ps1  ✅ 서버 배치 스크립트 (UTF-8 BOM 필수)
├── deploy/caddy/
│   └── game.caddy          ✅ Caddy 설정 (배포에 미포함, 최초 1회 수동)
└── docs/
    ├── GAME_DESIGN.md      기획
    ├── SERVER_SETUP.md     ⭐ 서버 최초 설정 지시서
    ├── DEPLOY.md           배포 동작과 함정
    └── HANDOFF.md          이 문서
```

Stage 1~10 을 **실제로 플레이할 수 있는 상태**다. 로비에서 스테이지를 고르고,
블록을 쌓아 실행하면 애니메이션으로 재생되고, 결과와 기록이 저장된다.

### 완료된 것

**`js/stages.js`** — Stage 1~10 (입문기, 퍼즐 챕터)
맵을 아스키 문자열로 정의합니다:
```
S = 시작   G = 목표   # = 벽   * = 별(모두 먹어야 클리어)   . = 빈칸
dir: 0=오른쪽 1=아래 2=왼쪽 3=위
```

난이도 곡선 (최적 블록 수):
```
3 → 5 → 7 → 2 → 8 → 9 → 11 → 14 → 18 → 29
                ↑                        ↑
       Stage 4는 "돌지 말고         Stage 10은 같은 패턴이
       뒤로 가면 되잖아" 깨닫는      길게 반복돼서 "반복 블록
       지점이라 일부러 낮음          있으면 좋겠다"를 유발
```
Stage 10이 다음 챕터(반복문 해금)로 넘어가는 **동기 부여 장치**입니다. 이 의도를
깨지 않게 유지해주세요.

**`js/storage.js`** — 저장 계층
지금은 localStorage를 쓰지만, **전부 async로 선언**돼 있습니다. 나중에 서버가
붙으면 함수 본문만 `fetch`로 바꾸면 되고 호출하는 쪽은 안 고쳐도 됩니다.
```js
Storage.getProgress()                    // 진행도
Storage.markCleared(stageId, total)      // 클리어 처리 + 다음 스테이지 해금
Storage.submitRecord(stageId, {blocks, timeMs, program})
Storage.getRankings(stageId)             // ← 서버 붙으면 여기가 진짜 랭킹이 됨
```

**`tools/verify-stages.js`** — 스테이지 검증
```bash
node codesurfing/tools/verify-stages.js
```
BFS로 각 스테이지가 실제로 풀리는지, 최적 블록 수가 몇인지 계산합니다.
별 수집은 비트마스크로 처리해서 "별 다 먹고 목표 도착"까지 검증합니다.

> **스테이지를 추가하거나 맵을 고치면 반드시 이걸 돌려보세요.**
> 손으로 최적 블록 수를 세면 틀립니다. (실제로 Stage 9가 Stage 10보다
> 어려운 난이도 역전이 이걸로 잡혔습니다)

---

## 4. 서버 조사 결과

### 확인된 구조
```
minwook.myds.me  (시놀로지 NAS, 외부 공개)
   └→ Caddy (리버스 프록시)
        └→ nginx
             └→ WordPress 5.8.2  "Game Log – Game Database"
                  └→ PHP + MySQL/MariaDB
```

이건 **NAS 쪽**이고, 게임이 올라갈 곳은 그 뒤의 `wook-server`(Windows)입니다.
기존 서비스들이 여기서 돌고 있습니다:

| 서비스 | 주소 | 포트 |
|--------|------|------|
| krpatcharchive-v2 | (별도 도메인) | 3000 |
| coteum | coteum.minwook.net | 3301 |
| **코드서핑** | **game.minwook.net/coding-surfing** | (API 없음, 3302 예약) |

배포는 GitHub Actions 러너가 Tailscale 로 들어가 SSH 로 파일을 올리는 방식입니다.
coteum, krpatcharchive-v2 와 같습니다. 자세한 건 [`DEPLOY.md`](./DEPLOY.md).

### 원격 세션에서 확인 못 한 것
`\\wook-server`는 내부망 이름이라 원격(클라우드) 세션에서는 접근이 **불가능**합니다.
(이름 해석 실패, SMB 445 포트 차단 확인함)

**로컬 세션에서 할 것** → [`SERVER_SETUP.md`](./SERVER_SETUP.md) 참고

### 🔴 보안 이슈 (게임과 별개로 처리 필요)

1. **WordPress 5.8.2는 2021년 11월 버전** — 약 5년치 보안 패치 누락.
   워드프레스는 인터넷에서 가장 많이 공격당하는 소프트웨어이고,
   **NAS 뒤에 있어서** 뚫리면 NAS 내부(사진/문서/백업)로 가는 발판이 됩니다.
   → 업데이트하거나, 안 쓰는 사이트면 외부 노출을 끊는 게 안전합니다.

2. **약한 비밀번호** — 대화 중 `1234` 계열 비밀번호가 언급됐습니다.
   외부 공개 서버라면 자동 공격 봇에 빠르게 뚫립니다. 변경 권장.

3. **이 리포는 public입니다.** DB 비밀번호·API 시크릿을 코드에 넣으면
   그대로 노출됩니다. 서버 접속 정보는 반드시 서버 쪽 설정 파일에 두세요.

---

## 5. 다음 할 일 (우선순위 순)

### A. 서버 최초 설정 ← **여기부터** (로컬 세션 필요)
[`SERVER_SETUP.md`](./SERVER_SETUP.md) 를 그대로 따라가면 됩니다.
운영 중인 서비스가 여러 개라 **순서가 중요합니다.**

### B. 실제로 눌러보기 (로컬 세션 필요)
원격 세션은 코드가 맞는지 논리로만 검증했습니다. 자동 검사는 두 개뿐이고
(`verify-stages.js`, `verify-ui.js`), 아래는 **아직 사람이 확인하지 않았습니다**:
- [ ] 터치로 블록이 잘 눌리는지 (버튼 크기, 반응)
- [ ] 실행 애니메이션이 자연스러운지 (`STEP_MS = 260`, `game.js`)
- [ ] 화면 회전·크기 변경 시 캐릭터가 칸에서 어긋나지 않는지
- [ ] 작은 화면(5.5인치 이하)에서 잘리는 곳이 없는지
- [ ] Stage 10(29블록)에서 코드 영역 스크롤이 답답하지 않은지

### C. 콘텐츠 확장
- [ ] Stage 11~20 (각성기 / 조건문 / 팩맨류)
- [ ] "만약에 [조건] 하면" 블록 — `engine.js`의 `step()`에 분기 처리 추가 필요
- [ ] 챕터 전환 연출 (호칭 승급)

### D. 랭킹 서버
- [ ] API 를 3302 포트에 올리기
- [ ] `game.caddy` 의 `handle /api/*` 주석 해제 → validate → reload
- [ ] `storage.js` 함수 본문을 fetch 로 교체 (호출부는 이미 전부 async)

제안 스키마:
```sql
CREATE TABLE rankings (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  stage_id    INT NOT NULL,
  user_id     VARCHAR(64) NOT NULL,
  nickname    VARCHAR(32) NOT NULL,
  block_count INT NOT NULL,     -- 1순위 정렬
  time_ms     INT NOT NULL,     -- 2순위 정렬
  program     JSON,             -- 제출한 블록 배열 (검증/리플레이용)
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_stage (stage_id, user_id),
  INDEX idx_rank (stage_id, block_count, time_ms)
);
```
`program`을 저장해두면 나중에 서버에서 실제로 돌려보고 **랭킹 조작을 검증**할 수 있습니다.

### E. 스토어 출시
- [ ] Capacitor로 APK 래핑
- [ ] 플레이스토어 등록

---

## 6. 로컬 세션에서만 가능한 작업

| 작업 | 원격 | 로컬 |
|------|:---:|:---:|
| 게임 코드 작성 | ✅ | ✅ |
| 스테이지 검증(BFS) | ✅ | ✅ |
| `\\wook-server` 접근 | ❌ | ✅ |
| Caddyfile 읽기/수정 | ❌ | ✅ |
| 서버 배포 | ❌ | ✅ |
| **브라우저로 실제 플레이 테스트** | ❌ | ✅ |

마지막 항목이 중요합니다. 원격 세션은 코드가 맞는지 **논리로만** 검증할 수 있어서,
실제로 눌러봐야 아는 문제(터치 반응, 레이아웃 깨짐, 애니메이션)는 못 잡습니다.

---

## 7. 로컬 세션 시작할 때

```powershell
cd <리포 경로>
git checkout claude/block-coding-game-design-efwu53
git pull
claude
```

첫 마디로 이 정도면 충분합니다:
```
codesurfing/docs/HANDOFF.md 읽고 이어서 작업하자.
```
