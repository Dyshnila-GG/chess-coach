// Курс обучения. Шаги: text — объяснение с доской, move — нужно найти ход(ы) на доске.
export type LessonStep =
  | { type: 'text'; text: string; fen?: string; arrows?: { from: string; to: string }[]; squares?: string[] }
  | { type: 'move'; text: string; fen: string; solution: string[]; success?: string; orientation?: 'w' | 'b' };

export type Lesson = { id: string; section: string; title: string; about: string; steps: LessonStep[] };

export const SECTIONS = ['Основы', 'Дебют', 'Безопасность', 'Тактика', 'Эндшпиль'];

export const LESSONS: Lesson[] = [];
