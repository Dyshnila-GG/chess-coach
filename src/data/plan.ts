// План развития: этапы по рейтингу. Составлен по общим советам тренеров:
// каждый день тактика, медленные партии с разбором, «проверка перед ходом»,
// один дебют за белых и чёрных, базовые эндшпили.

export type PlanStage = {
  id: string;
  title: string;
  range: [number, number];
  goal: string;
  lessons: string[];
  puzzles: { theme: string; count: number }[];
  focus: string[];
};

export const STAGES: PlanStage[] = [
  {
    id: 's1',
    title: 'Новичок',
    range: [0, 600],
    goal: 'Перестать зевать фигуры и научиться ставить мат.',
    lessons: ['board', 'pieces', 'notation', 'piece-values', 'mate-in-1', 'opening-principles', 'castling', 'blunder-check', 'hanging-pieces', 'scholar-defense', 'mate-queen', 'mate-ladder', 'stalemate'],
    puzzles: [
      { theme: 'mate1', count: 15 },
      { theme: 'hanging', count: 30 },
    ],
    focus: ['Проверка перед каждым ходом: шахи, взятия, угрозы', 'Не выводить ферзя рано', 'Рокировка до 10-го хода'],
  },
  {
    id: 's2',
    title: 'Начинающий',
    range: [600, 1000],
    goal: 'Видеть тактику и играть свой дебют.',
    lessons: ['italian', 'black-e4', 'black-d4', 'king-safety', 'fork', 'pin', 'skewer', 'double-attack', 'discovered', 'back-rank', 'opposition', 'passed-pawn'],
    puzzles: [
      { theme: 'fork', count: 9 },
      { theme: 'tactic', count: 40 },
      { theme: 'mate2', count: 5 },
    ],
    focus: ['Один дебют за белых и за чёрных', 'Искать вилки и связки у себя и у соперника', 'Разбирать каждую проигранную партию'],
  },
  {
    id: 's3',
    title: 'Любитель',
    range: [1000, 1400],
    goal: 'Считать варианты и играть по плану.',
    lessons: ['mate-in-2', 'open-file', 'outpost', 'converting'],
    puzzles: [
      { theme: 'tactic', count: 86 },
      { theme: 'mate2', count: 7 },
    ],
    focus: ['Ладьи — на открытые линии', 'Кони — на форпосты', 'Размены, когда ты впереди'],
  },
];

export const DAILY_TARGET = { puzzles: 10, games: 1, lessons: 1 };

export const HABITS = [
  'Каждый день решай 10+ задач — тактика даёт самый быстрый рост.',
  'Играй медленно: в настройках партии поставь скорость бота «Медленно» и думай над каждым ходом.',
  'После каждой партии открывай анализ и смотри свои зевки.',
  'Перед ходом: какие шахи, взятия и угрозы есть у соперника после него?',
  'Играй против ботов чуть сильнее себя (+100–200 Elo).',
];

export function stageFor(rating: number) {
  return STAGES.find((s) => rating < s.range[1]) || STAGES[STAGES.length - 1];
}
