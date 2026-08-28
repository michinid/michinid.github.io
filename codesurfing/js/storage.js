// 코드서핑 - 저장 계층
//
// 지금은 브라우저 localStorage에 저장한다. 나중에 서버(랭킹 API)가 붙으면
// 이 파일의 함수 본문만 fetch로 바꾸면 되고, 호출하는 쪽은 손댈 필요가 없다.
// 그래서 지금 당장은 즉시 값을 돌려줄 수 있어도 전부 async로 둔다.

const Storage = (() => {
  const KEY_PROGRESS = 'codesurfing.progress.v1';
  const KEY_RECORDS = 'codesurfing.records.v1';
  const KEY_PLAYER = 'codesurfing.player.v1';

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      // 사생활 보호 모드 등으로 저장소를 못 쓰는 경우에도 게임은 돌아가야 한다
      console.warn('저장소를 읽을 수 없습니다:', e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('저장소에 쓸 수 없습니다:', e);
      return false;
    }
  }

  // 기기별 익명 ID. 서버 랭킹이 붙으면 이 값이 유저 식별자가 된다.
  async function getPlayer() {
    let p = read(KEY_PLAYER, null);
    if (!p) {
      p = {
        id: 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
        nickname: '김준',
      };
      write(KEY_PLAYER, p);
    }
    return p;
  }

  async function setNickname(nickname) {
    const p = await getPlayer();
    p.nickname = nickname;
    write(KEY_PLAYER, p);
    return p;
  }

  // { clearedStages: [1,2,...], maxUnlocked: 3 }
  async function getProgress() {
    return read(KEY_PROGRESS, { clearedStages: [], maxUnlocked: 1 });
  }

  async function markCleared(stageId, totalStages) {
    const prog = await getProgress();
    if (!prog.clearedStages.includes(stageId)) prog.clearedStages.push(stageId);
    // 다음 스테이지 해금 (마지막 스테이지를 넘어가지는 않게)
    const nextUnlock = Math.min(stageId + 1, totalStages);
    prog.maxUnlocked = Math.max(prog.maxUnlocked, nextUnlock);
    write(KEY_PROGRESS, prog);
    return prog;
  }

  // 스테이지별 개인 최고 기록.
  // { [stageId]: { blocks, timeMs, program, at } }
  async function getRecords() {
    return read(KEY_RECORDS, {});
  }

  async function getRecord(stageId) {
    const all = await getRecords();
    return all[stageId] || null;
  }

  // 랭킹 정렬 기준과 동일: 블록 수가 우선, 같으면 시간이 짧은 쪽.
  function isBetter(candidate, current) {
    if (!current) return true;
    if (candidate.blocks !== current.blocks) return candidate.blocks < current.blocks;
    return candidate.timeMs < current.timeMs;
  }

  // 기록을 제출한다. 개인 최고 기록이면 갱신하고 결과를 알려준다.
  async function submitRecord(stageId, { blocks, timeMs, program }) {
    const all = await getRecords();
    const prev = all[stageId] || null;
    const candidate = { blocks, timeMs, program, at: Date.now() };
    const improved = isBetter(candidate, prev);

    if (improved) {
      all[stageId] = candidate;
      write(KEY_RECORDS, all);
    }
    return { improved, record: all[stageId], previous: prev };
  }

  // 스테이지 랭킹. 지금은 내 기록 하나뿐이지만, 서버가 붙으면
  // 여기서 다른 사람 기록까지 받아오게 된다.
  async function getRankings(stageId) {
    const rec = await getRecord(stageId);
    if (!rec) return [];
    const player = await getPlayer();
    return [{
      rank: 1,
      nickname: player.nickname,
      blocks: rec.blocks,
      timeMs: rec.timeMs,
      isMe: true,
    }];
  }

  async function resetAll() {
    [KEY_PROGRESS, KEY_RECORDS].forEach(k => {
      try { localStorage.removeItem(k); } catch (e) { /* 무시 */ }
    });
  }

  return {
    getPlayer, setNickname,
    getProgress, markCleared,
    getRecords, getRecord, submitRecord,
    getRankings, resetAll,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Storage };
}
