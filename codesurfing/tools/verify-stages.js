#!/usr/bin/env node
// 스테이지 검증 도구
//   실행: node codesurfing/tools/verify-stages.js
//
// 각 스테이지가 실제로 풀 수 있는지 BFS로 확인하고, 최적 블록 수를 계산한다.
// 스테이지를 추가하거나 맵을 고친 뒤에는 반드시 한 번 돌려볼 것.

const path = require('path');
const { STAGE_DATA } = require(path.join(__dirname, '..', 'js', 'stages.js'));

const DIR_VECT = [[1, 0], [0, 1], [-1, 0], [0, -1]];

// (x, y, 방향, 먹은 별 비트마스크) 상태 공간을 너비 우선으로 훑어
// 목표 도달에 필요한 최소 블록 수를 구한다. 못 풀면 null.
function solve(st) {
  const wallSet = new Set(st.walls.map(w => `${w.x},${w.y}`));
  const starIdx = new Map(st.stars.map((s, i) => [`${s.x},${s.y}`, i]));
  const allStars = (1 << st.stars.length) - 1;

  const startKey = `${st.start.x},${st.start.y}`;
  const startMask = starIdx.has(startKey) ? (1 << starIdx.get(startKey)) : 0;

  const key = (x, y, d, m) => `${x},${y},${d},${m}`;
  const start = { x: st.start.x, y: st.start.y, d: st.start.dir, m: startMask };

  const seen = new Set([key(start.x, start.y, start.d, start.m)]);
  let frontier = [start];
  let depth = 0;

  while (frontier.length) {
    for (const s of frontier) {
      if (s.x === st.goal.x && s.y === st.goal.y && s.m === allStars) return depth;
    }
    const next = [];
    for (const s of frontier) {
      for (const cmd of st.blocks) {
        let { x, y, d, m } = s;
        if (cmd === 'left') d = (d + 3) % 4;
        else if (cmd === 'right') d = (d + 1) % 4;
        else if (cmd === 'forward' || cmd === 'back') {
          const sign = cmd === 'forward' ? 1 : -1;
          const [dx, dy] = DIR_VECT[d];
          const nx = x + dx * sign, ny = y + dy * sign;
          if (nx < 0 || nx >= st.cols || ny < 0 || ny >= st.rows) continue;
          if (wallSet.has(`${nx},${ny}`)) continue;
          x = nx; y = ny;
          if (starIdx.has(`${x},${y}`)) m |= (1 << starIdx.get(`${x},${y}`));
        } else {
          continue; // 시뮬레이션에 영향 없는 블록(대기 등)은 최적해 계산에서 제외
        }
        const k = key(x, y, d, m);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ x, y, d, m });
      }
    }
    frontier = next;
    depth++;
    if (depth > 500) return null;
  }
  return null;
}

let failed = 0;
let prevOpt = 0;
const results = [];

for (const st of STAGE_DATA) {
  const problems = [];
  if (!st.start) problems.push('시작점(S) 없음');
  if (!st.goal) problems.push('목표(G) 없음');
  if (!st.map.every(r => r.length === st.cols)) problems.push('맵 각 줄 길이가 다름');

  const opt = (st.start && st.goal) ? solve(st) : null;
  if (st.start && st.goal && opt === null) problems.push('풀 수 없음(도달 경로 없음)');

  if (problems.length) failed++;
  results.push({ st, opt, problems });

  const status = problems.length
    ? `\x1b[31m실패\x1b[0m ${problems.join(', ')}`
    : `\x1b[32m정상\x1b[0m 최적 ${String(opt).padStart(2)}블록`;

  console.log(
    `Stage ${String(st.id).padStart(2)} [${st.cols}x${st.rows}] ` +
    `${st.title.padEnd(14)} ${status}  ` +
    `(별 ${st.stars.length}, 벽 ${st.walls.length}, 블록종류 ${st.blocks.length})`
  );
}

// 난이도 역전 경고: 최적 블록 수가 앞 스테이지보다 크게 떨어지면 알려준다.
// (의도한 경우도 있으므로 실패로 처리하지는 않는다)
console.log('');
for (const { st, opt } of results) {
  if (opt !== null && opt < prevOpt) {
    console.log(`\x1b[33m참고\x1b[0m Stage ${st.id}(${opt}블록)이 앞 스테이지(${prevOpt}블록)보다 쉬움 - 의도한 것인지 확인`);
  }
  if (opt !== null) prevOpt = opt;
}

if (failed) {
  console.log(`\n\x1b[31m${failed}개 스테이지에 문제가 있습니다.\x1b[0m`);
  process.exit(1);
}
console.log(`\x1b[32m전체 ${STAGE_DATA.length}개 스테이지 통과\x1b[0m`);
