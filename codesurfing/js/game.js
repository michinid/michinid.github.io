// 코드서핑 - 화면과 조작
//
// 시뮬레이션 규칙은 engine.js, 스테이지는 stages.js, 저장은 storage.js 에 있다.
// 이 파일은 그것들을 화면에 붙이는 일만 한다.

(() => {
  const $ = id => document.getElementById(id);

  const BLOCK_LABEL = {
    forward: { text: '앞으로 가기', icon: '⬆️', short: '앞으로', kind: 'move' },
    back:    { text: '뒤로 가기',   icon: '⬇️', short: '뒤로',   kind: 'move' },
    left:    { text: '왼쪽 회전',   icon: '↪️', short: '좌회전', kind: 'turn' },
    right:   { text: '오른쪽 회전', icon: '↩️', short: '우회전', kind: 'turn' },
  };

  const STEP_MS = 260; // 블록 하나를 실행하는 데 걸리는 시간

  const state = {
    stage: null,     // 현재 스테이지 (STAGE_DATA 의 항목)
    optimal: null,   // 현재 스테이지의 최적 블록 수
    program: [],     // 지금 짠 블록 순서
    running: false,
    lastFrame: null, // 창 크기가 바뀌어도 캐릭터를 제자리에 다시 그리려고 들고 있는다
    progress: null,
    records: {},
  };

  // ── 로비 ────────────────────────────────────

  function chapterOf(stageId) {
    return CHAPTERS.find(c => stageId >= c.range[0] && stageId <= c.range[1]) || CHAPTERS[0];
  }

  async function renderLobby() {
    state.progress = await Storage.getProgress();
    state.records = await Storage.getRecords();

    const cleared = state.progress.clearedStages.length;
    const total = STAGE_DATA.length;

    // 호칭은 "지금까지 깬 것" 기준으로 보여준다.
    // 아직 못 깬 스테이지의 호칭을 미리 보여주면 성장하는 느낌이 사라진다.
    const ch = chapterOf(Math.max(1, cleared));
    $('rank-name').textContent = ch.title;
    $('chapter-name').textContent = `${ch.name} · ${ch.genre}`;

    $('progress-fill').style.width = `${(cleared / total) * 100}%`;
    $('progress-text').textContent = `${cleared} / ${total} 클리어`;

    const grid = $('stage-grid');
    grid.innerHTML = '';

    for (const st of STAGE_DATA) {
      const unlocked = st.id <= state.progress.maxUnlocked;
      const rec = state.records[st.id];

      const btn = document.createElement('button');
      btn.className = 'stage-btn';
      btn.type = 'button';

      if (!unlocked) {
        btn.classList.add('locked');
        btn.disabled = true;
        btn.innerHTML = `<div class="no">🔒</div><div class="ttl">잠김</div>`;
      } else {
        if (rec) {
          btn.classList.add('cleared');
          // 최적 블록 수로 깼으면 따로 표시해준다. 이게 이 게임의 목표다.
          const opt = Engine.findOptimal(st);
          if (opt !== null && rec.blocks <= opt) btn.classList.add('perfect');
        }
        btn.innerHTML =
          `<div class="no">${st.id}</div>` +
          `<div class="ttl">${st.title}</div>` +
          `<div class="rec">${rec ? `${rec.blocks}블록` : '&nbsp;'}</div>`;
        btn.onclick = () => openStage(st);
      }
      grid.appendChild(btn);
    }
  }

  // ── 스테이지 열기 ───────────────────────────

  function openStage(stage) {
    state.stage = stage;
    state.optimal = Engine.findOptimal(stage);
    state.program = [];
    state.running = false;

    $('st-no').textContent = `Stage ${stage.id}`;
    $('st-title').textContent = stage.title;
    $('opt-n').textContent = state.optimal ?? '?';
    $('quote').innerHTML = `<b>김준</b> — "${stage.quote}"<br>${stage.brief}`;

    const rec = state.records[stage.id];
    $('s-best').textContent = rec ? `${rec.blocks}` : '-';
    $('s-best').className = 'n' + (rec && state.optimal !== null && rec.blocks <= state.optimal ? ' best' : '');

    buildGrid();
    buildPalette();
    renderProgram();

    $('lobby').hidden = true;
    $('game').hidden = false;
    window.scrollTo(0, 0);
  }

  function backToLobby() {
    if (state.running) return;
    $('game').hidden = true;
    $('lobby').hidden = false;
    renderLobby();
  }

  // ── 그리드 ──────────────────────────────────

  function buildGrid() {
    const st = state.stage;
    const grid = $('grid');
    grid.style.gridTemplateColumns = `repeat(${st.cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${st.rows}, 1fr)`;
    grid.innerHTML = '';

    const wallSet = new Set(st.walls.map(w => `${w.x},${w.y}`));
    const starIdx = new Map(st.stars.map((s, i) => [`${s.x},${s.y}`, i]));

    for (let y = 0; y < st.rows; y++) {
      for (let x = 0; x < st.cols; x++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        const key = `${x},${y}`;

        if (wallSet.has(key)) cell.classList.add('wall');
        if (x === st.goal.x && y === st.goal.y) {
          cell.classList.add('goal');
          cell.innerHTML = '<span class="mark">🚩</span>';
        }
        if (starIdx.has(key)) {
          cell.innerHTML = `<span class="mark star" data-star="${starIdx.get(key)}">⭐</span>`;
        }
        grid.appendChild(cell);
      }
    }

    const char = document.createElement('div');
    char.id = 'char';
    char.innerHTML = '<div class="body"><span class="face">🤓</span></div>';
    grid.appendChild(char);

    drawFrame(Engine.startState(Engine.index(st)));
  }

  // 한 프레임(상태 하나)을 화면에 반영한다.
  function drawFrame(frame) {
    state.lastFrame = frame;
    const st = state.stage;
    const grid = $('grid');
    const char = $('char');
    if (!char) return;

    // 셀 크기는 화면 폭에 따라 달라진다. 그릴 때마다 다시 잰다.
    const cw = grid.clientWidth / st.cols;
    const chh = grid.clientHeight / st.rows;

    char.style.width = `${cw}px`;
    char.style.height = `${chh}px`;
    char.style.left = `${frame.x * cw}px`;
    char.style.top = `${frame.y * chh}px`;

    const body = char.querySelector('.body');
    body.style.setProperty('--rot', `${Engine.DIR_DEG[frame.dir]}deg`);
    body.style.transform = `rotate(${Engine.DIR_DEG[frame.dir]}deg)`;

    // 먹은 별은 흐리게
    grid.querySelectorAll('.mark.star').forEach(el => {
      const i = Number(el.dataset.star);
      el.classList.toggle('taken', (frame.mask & (1 << i)) !== 0);
    });

    // 벽에 부딪히면 살짝 튕긴다. 왜 안 움직였는지 보이게.
    char.classList.toggle('bump', !!frame.blocked);

    const collected = countBits(frame.mask);
    $('s-star').textContent = st.stars.length ? `${collected}/${st.stars.length}` : '-';
  }

  function countBits(n) {
    let c = 0;
    while (n) { c += n & 1; n >>= 1; }
    return c;
  }

  // ── 블록 팔레트 ─────────────────────────────

  function buildPalette() {
    const pal = $('palette');
    pal.innerHTML = '';
    const blocks = state.stage.blocks;
    pal.classList.toggle('one', blocks.length === 1);

    for (const cmd of blocks) {
      const b = BLOCK_LABEL[cmd];
      if (!b) continue;
      const btn = document.createElement('button');
      btn.className = `bbtn ${b.kind}`;
      btn.type = 'button';
      btn.innerHTML = `<span>${b.icon}</span>${b.text}`;
      btn.onclick = () => {
        if (state.running) return;
        state.program.push(cmd);
        renderProgram();
      };
      pal.appendChild(btn);
    }
  }

  // ── 프로그램 ────────────────────────────────

  function renderProgram() {
    const wrap = $('program');
    wrap.innerHTML = '';

    state.program.forEach((cmd, i) => {
      const b = BLOCK_LABEL[cmd];
      const el = document.createElement('div');
      el.className = `pblock ${b.kind}`;
      el.innerHTML = `<span class="i">${i + 1}</span>${b.icon} ${b.short}`;
      el.onclick = () => {
        if (state.running) return;
        state.program.splice(i, 1);
        renderProgram();
      };
      wrap.appendChild(el);
    });

    const n = state.program.length;
    $('s-blocks').textContent = n;
    // 최적보다 많이 쓰면 눈에 띄게 한다. 줄이고 싶어지도록.
    $('s-blocks').className = 'n' + (state.optimal !== null && n > state.optimal ? ' over' : '');
    $('prog-hint').textContent = n ? '(블록을 누르면 지워집니다)' : '';
    $('run-btn').disabled = n === 0;
  }

  // ── 실행 ────────────────────────────────────

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function run() {
    if (state.running || state.program.length === 0) return;
    state.running = true;
    $('run-btn').disabled = true;

    const result = Engine.simulate(state.stage, state.program);
    const started = performance.now();

    for (let i = 0; i < result.frames.length; i++) {
      drawFrame(result.frames[i]);
      highlight(i - 1);
      await sleep(i === 0 ? 160 : STEP_MS);
    }
    highlight(-1);

    const elapsed = (performance.now() - started) / 1000;
    await sleep(220);
    await finish(result.success, elapsed);

    state.running = false;
    $('run-btn').disabled = state.program.length === 0;
  }

  // 실행 중인 블록에 표시를 준다. 어디까지 진행됐는지 보이게.
  function highlight(idx) {
    const blocks = $('program').children;
    for (let i = 0; i < blocks.length; i++) {
      blocks[i].classList.toggle('now', i === idx);
    }
  }

  function resetRun() {
    if (state.running) return;
    drawFrame(Engine.startState(Engine.index(state.stage)));
    highlight(-1);
  }

  // ── 결과 ────────────────────────────────────

  async function finish(success, elapsed) {
    const st = state.stage;
    const used = state.program.length;
    const opt = state.optimal;
    const perfect = success && opt !== null && used <= opt;

    let improved = false;
    if (success) {
      const res = await Storage.submitRecord(st.id, {
        blocks: used,
        timeMs: Math.round(elapsed * 1000),
        program: [...state.program],
      });
      improved = res.improved;
      await Storage.markCleared(st.id, STAGE_DATA.length);
      state.progress = await Storage.getProgress();
      state.records = await Storage.getRecords();
    }

    $('r-emoji').textContent = !success ? '🤔' : perfect ? '🏆' : '🎉';
    $('r-title').textContent = !success ? '아직 도착 못했어' : perfect ? '완벽한 클리어!' : '클리어!';
    $('r-badge').textContent = improved && success ? '⚡ 내 최고 기록 경신!' : '';
    $('r-quote').textContent = quoteFor(success, perfect, used, opt);

    $('r-blocks').textContent = used;
    $('r-opt').textContent = opt ?? '?';
    $('r-time').textContent = `${elapsed.toFixed(1)}s`;

    // 마지막 스테이지를 깼으면 "다음"이 갈 곳이 없다.
    const hasNext = success && st.id < STAGE_DATA.length;
    $('next-btn').textContent = hasNext ? '다음 스테이지' : '로비로';

    $('overlay').classList.add('show');
  }

  // 김준의 성격(비효율을 못 참는 극T)이 드러나는 말을 고른다.
  function quoteFor(success, perfect, used, opt) {
    if (!success) {
      return '"어라, 깃발까지 못 갔네. 블록 순서를 다시 살펴볼까?"';
    }
    if (perfect) {
      return '"오, 낭비 없이 딱 맞췄는데? 이런 게 재밌단 말이지."';
    }
    const over = opt === null ? null : used - opt;
    if (over !== null && over <= 2) {
      return `"음... 되긴 했는데 ${over}개가 남는 것 같은데. 조금만 더 줄여볼까?"`;
    }
    return `"이렇게도 되긴 하네. 근데 ${opt}개로도 될 것 같은데... 영 찜찜한걸."`;
  }

  // ── 연결 ────────────────────────────────────

  $('back-btn').onclick = backToLobby;
  $('run-btn').onclick = run;
  $('reset-btn').onclick = resetRun;
  $('clear-btn').onclick = () => {
    if (state.running) return;
    state.program = [];
    renderProgram();
    resetRun();
  };

  $('retry-btn').onclick = () => {
    $('overlay').classList.remove('show');
    state.program = [];
    renderProgram();
    resetRun();
  };

  $('next-btn').onclick = () => {
    $('overlay').classList.remove('show');
    const next = STAGE_DATA.find(s => s.id === state.stage.id + 1);
    // 방금 깨서 해금됐을 수 있으므로 최신 진행도로 확인한다.
    if (next && next.id <= state.progress.maxUnlocked) {
      openStage(next);
    } else {
      backToLobby();
    }
  };

  // 화면이 돌아가거나 크기가 바뀌면 셀 크기가 달라진다.
  // 캐릭터는 픽셀 좌표로 놓여 있어서 다시 그려주지 않으면 칸에서 어긋난다.
  window.addEventListener('resize', () => {
    if (state.stage && state.lastFrame) drawFrame(state.lastFrame);
  });

  renderLobby();
})();
