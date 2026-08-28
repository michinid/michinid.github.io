// 코드서핑 - 스테이지 데이터
// 맵 기호: S=시작, G=목표, #=벽, *=별(모두 먹어야 클리어), .=빈칸
// dir: 0=오른쪽, 1=아래, 2=왼쪽, 3=위

const CHAPTERS = [
  {
    id: 1,
    name: '입문기',
    genre: '퍼즐',
    title: '게임 오타쿠',
    range: [1, 10],
    unlockText: '움직임 블록',
  },
];

const STAGES = [
  {
    id: 1,
    title: '첫 발걸음',
    quote: '어? 저 캐릭터는 어떻게 움직이는 거지?',
    brief: '블록을 순서대로 놓아서 캐릭터를 깃발까지 옮겨보자.',
    dir: 0,
    blocks: ['forward'],
    map: [
      '.....',
      '.....',
      'S..G.',
      '.....',
      '.....',
    ],
  },
  {
    id: 2,
    title: '방향을 바꿔라',
    quote: '직진만으로는 저기까지 못 가는데... 방향을 바꿔야 하나?',
    brief: '회전 블록을 쓰면 캐릭터가 바라보는 방향이 바뀐다.',
    dir: 0,
    blocks: ['forward', 'left', 'right'],
    map: [
      '..G..',
      '.....',
      'S....',
      '.....',
      '.....',
    ],
  },
  {
    id: 3,
    title: '벽을 돌아서',
    quote: '벽에 막히면 그냥 멈추네. 그럼 돌아가면 되겠다.',
    brief: '벽은 통과할 수 없다. 돌아가는 길을 만들어보자.',
    dir: 0,
    blocks: ['forward', 'left', 'right'],
    map: [
      '.....',
      '.....',
      'S#G..',
      '.....',
      '.....',
    ],
  },
  {
    id: 4,
    title: '뒤로도 갈 수 있다',
    quote: '굳이 두 번 돌 필요가 있나? 그냥 뒤로 가면 되잖아.',
    brief: '뒤로 가기는 방향을 바꾸지 않고 뒤로 한 칸 움직인다.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      '.....',
      '.....',
      '.G.S#',
      '.....',
      '.....',
    ],
  },
  {
    id: 5,
    title: '별을 챙겨서',
    quote: '별을 다 안 먹으면 깃발이 안 열리는 구조구나.',
    brief: '별을 모두 먹은 뒤에 깃발에 도착해야 클리어된다.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      '.....',
      '..*..',
      'S...G',
      '.....',
      '.....',
    ],
  },
  {
    id: 6,
    title: '지그재그',
    quote: '길이 막혀 있으니 위아래로 왔다 갔다 해야겠네.',
    brief: '벽 사이로 난 길을 따라 깃발까지 가보자.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      '....G',
      '.###.',
      '.....',
      '.###.',
      'S....',
    ],
  },
  {
    id: 7,
    title: '좁은 길',
    quote: '한 칸씩만 열려 있어. 순서를 정확히 짜야 해.',
    brief: '한 칸이라도 틀리면 벽에 막힌다. 신중하게.',
    dir: 1,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      'S.###',
      '.#...',
      '...#.',
      '##.#.',
      '....G',
    ],
  },
  {
    id: 8,
    title: '별 두 개',
    quote: '어느 쪽부터 먹는 게 더 짧을까? 순서가 중요하겠는데.',
    brief: '별 두 개를 모두 먹고 깃발로. 순서에 따라 블록 수가 달라진다.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      '*....',
      '.....',
      'S...G',
      '.....',
      '*....',
    ],
  },
  {
    id: 9,
    title: '작은 미로',
    quote: '이건 좀 복잡한데... 머릿속으로 먼저 그려보자.',
    brief: '길이 여러 갈래다. 가장 짧은 길을 찾아보자.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      'S...#',
      '###..',
      '....#',
      '.###.',
      '....G',
    ],
  },
  {
    id: 10,
    title: '똑같은 걸 계속',
    quote: '잠깐, 이거 아까랑 똑같은 걸 계속 반복하고 있잖아. 이걸 한 번에 묶을 순 없나?',
    brief: '길이 길다. 같은 패턴이 반복되는 게 보이는지 확인해보자.',
    dir: 0,
    blocks: ['forward', 'back', 'left', 'right'],
    map: [
      'S......',
      '######.',
      '.......',
      '.######',
      '.......',
      '######.',
      '......G',
    ],
  },
];

// 맵 문자열을 파싱해서 좌표 정보로 변환
function parseStage(stage) {
  const map = stage.map;
  const rows = map.length;
  const cols = map[0].length;
  const walls = [];
  const stars = [];
  let start = null;
  let goal = null;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const ch = map[y][x];
      if (ch === '#') walls.push({ x, y });
      else if (ch === '*') stars.push({ x, y });
      else if (ch === 'S') start = { x, y };
      else if (ch === 'G') goal = { x, y };
    }
  }

  return {
    ...stage,
    cols,
    rows,
    walls,
    stars,
    start: { ...start, dir: stage.dir },
    goal,
  };
}

const STAGE_DATA = STAGES.map(parseStage);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { STAGES, STAGE_DATA, CHAPTERS, parseStage };
}
