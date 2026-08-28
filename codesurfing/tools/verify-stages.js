#!/usr/bin/env node
// 스테이지 검증 도구
//   실행: node codesurfing/tools/verify-stages.js
//
// 각 스테이지가 실제로 풀 수 있는지 확인하고 최적 블록 수를 계산한다.
// 스테이지를 추가하거나 맵을 고친 뒤에는 반드시 한 번 돌려볼 것.
// 손으로 최적 블록 수를 세면 틀린다.
//
// 시뮬레이션 규칙은 js/engine.js 한 곳에만 있다. 게임 화면과 이 도구가
// 같은 코드를 쓰므로, 여기서 나온 최적 블록 수는 실제로 달성 가능한 값이다.

const path = require('path');
const { STAGE_DATA } = require(path.join(__dirname, '..', 'js', 'stages.js'));
const { Engine } = require(path.join(__dirname, '..', 'js', 'engine.js'));

const color = {
  red: s => `\x1b[31m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  yellow: s => `\x1b[33m${s}\x1b[0m`,
  dim: s => `\x1b[2m${s}\x1b[0m`,
};

// 한글은 터미널에서 두 칸을 차지해서 padEnd 로는 줄이 맞지 않는다.
function padDisplay(text, width) {
  let w = 0;
  for (const ch of text) w += /[ᄀ-ᇿ　-〿가-힯＀-￯]/.test(ch) ? 2 : 1;
  return text + ' '.repeat(Math.max(0, width - w));
}

let failed = 0;
const results = [];

for (const st of STAGE_DATA) {
  const problems = [];

  if (!st.start) problems.push('시작점(S) 없음');
  if (!st.goal) problems.push('목표(G) 없음');
  if (!st.map.every(r => r.length === st.cols)) problems.push('맵 각 줄 길이가 다름');
  if (!st.blocks || st.blocks.length === 0) problems.push('사용 가능한 블록이 없음');

  let opt = null;
  if (st.start && st.goal) {
    // 길이만 믿지 않는다. 실제 블록 순서를 받아서 시뮬레이터로 다시 돌려본다.
    // 탐색과 실행이 어긋나면(규칙이 갈라지면) 여기서 잡힌다.
    const solution = Engine.findSolution(st);
    if (solution === null) {
      problems.push('풀 수 없음(도달 경로 없음)');
    } else {
      opt = solution.length;
      const replay = Engine.simulate(st, solution);
      if (!replay.success) {
        problems.push(`최적해를 재생했는데 클리어되지 않음 [${solution.join(' ')}]`);
      }
      // 최적해에 없는 블록이 쓰였는지 (스테이지가 허용하지 않은 블록)
      const notAllowed = solution.filter(c => !st.blocks.includes(c));
      if (notAllowed.length) {
        problems.push(`허용되지 않은 블록 사용: ${[...new Set(notAllowed)].join(', ')}`);
      }
    }
  }

  if (problems.length) failed++;
  results.push({ st, opt, problems });

  const status = problems.length
    ? `${color.red('실패')} ${problems.join(', ')}`
    : `${color.green('정상')} 최적 ${String(opt).padStart(2)}블록`;

  console.log(
    `Stage ${String(st.id).padStart(2)} [${st.cols}x${st.rows}] ` +
    `${padDisplay(st.title, 16)} ${status}  ` +
    color.dim(`(별 ${st.stars.length}, 벽 ${st.walls.length}, 블록종류 ${st.blocks.length})`)
  );
}

// 난이도 역전 알림.
// 의도한 경우도 있어서 실패로 처리하지는 않지만, 눈에는 띄게 한다.
const notes = [];
let prev = 0;
for (const { st, opt } of results) {
  if (opt !== null) {
    if (opt < prev) notes.push(`Stage ${st.id}(${opt}블록)이 앞 스테이지(${prev}블록)보다 쉬움`);
    prev = opt;
  }
}
if (notes.length) {
  console.log('');
  for (const n of notes) console.log(`${color.yellow('참고')} ${n} - 의도한 것인지 확인`);
}

console.log('');
if (failed) {
  console.log(color.red(`${failed}개 스테이지에 문제가 있습니다.`));
  process.exit(1);
}
console.log(color.green(`전체 ${STAGE_DATA.length}개 스테이지 통과`));
