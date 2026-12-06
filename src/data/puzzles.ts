import generated from './puzzles.json';

export type Puzzle = { id: string; fen: string; lastMove: string; solution: string[]; theme: string; rating: number };

export const THEMES: { key: string; title: string }[] = [
  { key: 'all', title: 'Все' },
  { key: 'mate1', title: 'Мат в 1' },
  { key: 'hanging', title: 'Забери фигуру' },
  { key: 'fork', title: 'Вилка' },
  { key: 'mate2', title: 'Мат в 2–3' },
  { key: 'tactic', title: 'Тактика' },
];

// Задачи сгенерированы скриптом scripts/genPuzzles.ts из партий ботов и проверены Stockfish.
export const PUZZLES: Puzzle[] = (generated as Puzzle[]).slice().sort((a, b) => a.rating - b.rating);
