// 코드서핑 - 시뮬레이션 엔진
//
// 브라우저와 검증 도구(node)가 **같은 규칙**을 쓰도록 여기 한 곳에만 둔다.
// 규칙이 두 벌로 갈라지면 화면에 보여주는 "최적 블록 수"가 실제로 도달 가능한
// 값과 어긋나서, 플레이어가 절대 달성할 수 없는 목표를 쫓게 된다.

const Engine = (() => {
  // 0=오른쪽, 1=아래, 2=왼쪽, 3=위
  const DIR_VECT = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const DIR_DEG = [0, 90, 180, 270];

  // 스테이지를 빠른 조회용 형태로 바꾼다. 매 프레임 배열을 훑지 않도록.
  function index(stage) {
    return {
      cols: stage.cols,
      rows: stage.rows,
      walls: new Set(stage.walls.map(w => `${w.x},${w.y}`)),
      starAt: new Map(stage.stars.map((s, i) => [`${s.x},${s.y}`, i])),
      allStars: (1 << stage.stars.length) - 1,
      goal: stage.goal,
      start: stage.start,
    };
  }

  function startState(ix) {
    const key = `${ix.start.x},${ix.start.y}`;
    return {
      x: ix.start.x,
      y: ix.start.y,
      dir: ix.start.dir,
      // 시작 칸에 별이 있으면 시작하자마자 먹은 것으로 친다
      mask: ix.starAt.has(key) ? (1 << ix.starAt.get(key)) : 0,
      blocked: false,
    };
  }

  // 블록 하나를 실행한 뒤의 상태를 돌려준다. 원본은 건드리지 않는다.
  // 벽이나 바깥으로 나가려 하면 제자리에 멈추고 blocked 를 세운다.
  function step(state, cmd, ix) {
    const next = { ...state, blocked: false };

    if (cmd === 'left') {
      next.dir = (state.dir + 3) % 4;
      return next;
    }
    if (cmd === 'right') {
      next.dir = (state.dir + 1) % 4;
      return next;
    }
    if (cmd === 'forward' || cmd === 'back') {
      const sign = cmd === 'forward' ? 1 : -1;
      const [dx, dy] = DIR_VECT[state.dir];
      const nx = state.x + dx * sign;
      const ny = state.y + dy * sign;

      const outside = nx < 0 || nx >= ix.cols || ny < 0 || ny >= ix.rows;
      if (outside || ix.walls.has(`${nx},${ny}`)) {
        next.blocked = true;
        return next;
      }

      next.x = nx;
      next.y = ny;
      const starKey = `${nx},${ny}`;
      if (ix.starAt.has(starKey)) next.mask |= (1 << ix.starAt.get(starKey));
      return next;
    }

    // 모르는 블록은 아무 일도 하지 않는다 (대기 블록 등)
    return next;
  }

  function isCleared(state, ix) {
    return state.x === ix.goal.x
        && state.y === ix.goal.y
        && state.mask === ix.allStars;
  }

  // 프로그램을 처음부터 끝까지 돌리고 매 단계 상태를 남긴다.
  // 화면에서는 이 기록을 순서대로 재생하기만 하면 된다.
  function simulate(stage, program) {
    const ix = index(stage);
    let state = startState(ix);
    const frames = [{ ...state, cmd: null }];

    for (const cmd of program) {
      state = step(state, cmd, ix);
      frames.push({ ...state, cmd });
    }

    return {
      frames,
      success: isCleared(state, ix),
      final: state,
    };
  }

  // 목표까지 가는 가장 짧은 블록 순서를 너비 우선으로 찾는다. 못 풀면 null.
  //
  // 상태에 방향과 "먹은 별"까지 넣어야 한다. 위치만으로 방문 처리하면
  // 같은 칸이라도 방향이 다르면 이후 경로가 달라지는 걸 놓친다.
  //
  // 길이만이 아니라 실제 순서를 돌려주는 이유: 검증 도구가 이 순서를
  // simulate 로 다시 돌려봐서 정말 클리어되는지 확인한다. 그래야 화면에
  // 보여주는 "최적 N블록"이 실제로 달성 가능한 값임을 보장할 수 있다.
  function findSolution(stage) {
    const ix = index(stage);
    const commands = stage.blocks.filter(
      c => c === 'forward' || c === 'back' || c === 'left' || c === 'right'
    );

    const key = s => `${s.x},${s.y},${s.dir},${s.mask}`;
    const start = startState(ix);

    // 되짚어 올라가려고 각 상태에 "어디서 어떤 블록으로 왔는지"를 남긴다
    let frontier = [{ state: start, from: null, cmd: null }];
    const seen = new Map([[key(start), frontier[0]]]);
    let depth = 0;

    const trace = node => {
      const out = [];
      for (let n = node; n && n.cmd; n = n.from) out.push(n.cmd);
      return out.reverse();
    };

    while (frontier.length) {
      for (const node of frontier) {
        if (isCleared(node.state, ix)) return trace(node);
      }

      const next = [];
      for (const node of frontier) {
        for (const cmd of commands) {
          const n = step(node.state, cmd, ix);
          if (n.blocked) continue; // 제자리에 멈춘 수는 낭비라 넓힐 필요가 없다
          const k = key(n);
          if (seen.has(k)) continue;
          const child = { state: n, from: node, cmd };
          seen.set(k, child);
          next.push(child);
        }
      }

      frontier = next;
      depth++;
      if (depth > 500) return null; // 안전장치
    }
    return null;
  }

  // 최소 블록 수만 필요할 때. 못 풀면 null.
  function findOptimal(stage) {
    const sol = findSolution(stage);
    return sol === null ? null : sol.length;
  }

  return {
    DIR_VECT, DIR_DEG, index, startState, step, isCleared,
    simulate, findSolution, findOptimal,
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Engine };
}
