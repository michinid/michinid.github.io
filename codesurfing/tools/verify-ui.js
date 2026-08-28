#!/usr/bin/env node
// 화면 연결 검증 도구
//   실행: node codesurfing/tools/verify-ui.js
//
// game.js 가 찾는 요소가 index.html 에 실제로 있는지 확인한다.
// id 오타는 예외를 던지지 않고 조용히 null 을 돌려주기 때문에,
// 화면 일부가 아무 말 없이 동작하지 않는 형태로 나타난다. 그걸 여기서 잡는다.
//
// 브라우저 없이 돌아가므로 CI 에서도 쓸 수 있다.

const fs = require('fs');
const path = require('path');

const base = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const gameJs = fs.readFileSync(path.join(base, 'js', 'game.js'), 'utf8');

const color = {
  red: s => `\x1b[31m${s}\x1b[0m`,
  green: s => `\x1b[32m${s}\x1b[0m`,
  yellow: s => `\x1b[33m${s}\x1b[0m`,
};

const problems = [];

// ── id 연결 ─────────────────────────────────
const htmlIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));

// game.js 안에서 코드로 만들어 붙이는 요소(예: 캐릭터)도 있다.
//   el.id = 'char'  형태를 찾아서 있는 것으로 친다.
const dynamicIds = new Set([...gameJs.matchAll(/\.id\s*=\s*'([^']+)'/g)].map(m => m[1]));

const usedIds = new Set([...gameJs.matchAll(/\$\('([^']+)'\)/g)].map(m => m[1]));

for (const id of [...usedIds].sort()) {
  if (!htmlIds.has(id) && !dynamicIds.has(id)) {
    problems.push(`game.js 가 찾는 #${id} 가 index.html 에 없습니다`);
  }
}

// ── script 태그 ─────────────────────────────
// 순서도 중요하다. game.js 는 나머지가 먼저 올라와 있어야 동작한다.
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const required = ['js/stages.js', 'js/engine.js', 'js/storage.js', 'js/game.js'];

for (const src of required) {
  if (!scripts.includes(src)) problems.push(`index.html 에 <script src="${src}"> 가 없습니다`);
  const file = path.join(base, src);
  if (!fs.existsSync(file)) problems.push(`${src} 파일이 없습니다`);
}

if (scripts.includes('js/game.js') && scripts[scripts.length - 1] !== 'js/game.js') {
  problems.push('game.js 는 마지막에 와야 합니다 (다른 파일을 먼저 읽어야 함)');
}

// ── 전역 이름 ───────────────────────────────
// game.js 는 다른 파일이 만든 전역을 그대로 쓴다. 이름이 어긋나면
// 화면이 통째로 안 뜨는데, 콘솔을 열어보기 전에는 알기 어렵다.
const globals = [
  ['STAGE_DATA', 'js/stages.js'],
  ['CHAPTERS', 'js/stages.js'],
  ['Engine', 'js/engine.js'],
  ['Storage', 'js/storage.js'],
];
for (const [name, file] of globals) {
  if (!gameJs.includes(name)) continue; // 안 쓰면 검사할 것도 없다
  const src = fs.readFileSync(path.join(base, file), 'utf8');
  const declared = new RegExp(`(const|let|var|function)\\s+${name}\\b`).test(src);
  if (!declared) problems.push(`${file} 에 ${name} 이 선언돼 있지 않습니다`);
}

// ── 결과 ────────────────────────────────────
console.log(`id ${usedIds.size}개 · script ${scripts.length}개 · 전역 ${globals.length}개 확인`);

if (problems.length) {
  console.log('');
  for (const p of problems) console.log(`${color.red('실패')} ${p}`);
  console.log('');
  console.log(color.red(`${problems.length}개 문제가 있습니다.`));
  process.exit(1);
}

console.log(color.green('화면 연결 정상'));
