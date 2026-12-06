import { Chess } from 'chess.js';
import { analyse, lineScore } from './engine';

export type Bot = { id: string; name: string; elo: number; piece: string; color: string; about: string };

export const BOTS: Bot[] = [
  { id: 'b250', name: 'Пешка', elo: 250, piece: 'wp', color: '#7A9E5A', about: 'Только учится. Часто зевает фигуры.' },
  { id: 'b400', name: 'Бобёр', elo: 400, piece: 'wn', color: '#8C6F4E', about: 'Знает правила, но видит на ход вперёд.' },
  { id: 'b600', name: 'Ученик', elo: 600, piece: 'wb', color: '#5B87B5', about: 'Иногда находит простую тактику.' },
  { id: 'b800', name: 'Любитель', elo: 800, piece: 'wr', color: '#9C6BB0', about: 'Играет по дебютным принципам.' },
  { id: 'b1000', name: 'Клубный', elo: 1000, piece: 'wq', color: '#C2803F', about: 'Наказывает за незащищённые фигуры.' },
  { id: 'b1200', name: 'Опытный', elo: 1200, piece: 'wk', color: '#B5534A', about: 'Редко зевает, любит вилки.' },
  { id: 'b1500', name: 'Кандидат', elo: 1500, piece: 'bn', color: '#4F8F7E', about: 'Крепкий игрок, хорошо считает.' },
  { id: 'b1800', name: 'Эксперт', elo: 1800, piece: 'bb', color: '#47658F', about: 'Позиционная игра и тактика.' },
  { id: 'b2000', name: 'Мастер', elo: 2000, piece: 'br', color: '#7A4F8F', about: 'Уровень сильного клубного мастера.' },
  { id: 'b2300', name: 'Гроссмейстер', elo: 2300, piece: 'bq', color: '#8F4F4F', about: 'Почти не ошибается.' },
  { id: 'b2700', name: 'Машина', elo: 2700, piece: 'bk', color: '#3A3A3A', about: 'Сильнейший бот.' },
];

export function botForElo(elo: number): Bot {
  const preset = BOTS.find((b) => b.elo === elo);
  if (preset) return preset;
  return { id: 'custom', name: 'Свой бот', elo, piece: 'wn', color: '#6B6B6B', about: '' };
}

function lerp(elo: number, pts: [number, number][]) {
  if (elo <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (elo <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      return y0 + ((y1 - y0) * (elo - x0)) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}

// Выбор хода бота под заданный Elo.
// От 1320 Elo силу ограничивает сам Stockfish (UCI_Elo). Ниже — слабость делается вручную:
// малая глубина, выбор не лучшего хода (чем ниже Elo, тем чаще) и случайные зевки.
export async function botMove(fen: string, elo: number): Promise<string | null> {
  const game = new Chess(fen);
  const legal = game.moves({ verbose: true });
  if (!legal.length) return null;

  if (elo >= 1320) {
    const movetime = elo >= 2200 ? 900 : elo >= 1800 ? 700 : 500;
    const r = await analyse({ fen, movetime, elo: Math.min(Math.round(elo), 3190) });
    return r.bestmove;
  }

  const depth = Math.round(lerp(elo, [[100, 1], [500, 2], [800, 4], [1100, 6], [1320, 8]]));
  const multipv = Math.min(10, legal.length);
  const r = await analyse({ fen, depth, multipv });
  const lines = r.lines.filter((l) => l.pv && l.pv.length);
  if (!lines.length) return r.bestmove;

  const pBlunder = lerp(elo, [[100, 0.4], [400, 0.22], [700, 0.12], [1000, 0.06], [1320, 0.02]]);
  if (Math.random() < pBlunder) {
    const m = legal[Math.floor(Math.random() * legal.length)];
    return m.from + m.to + (m.promotion || '');
  }

  const T = lerp(elo, [[100, 350], [400, 220], [700, 130], [1000, 70], [1320, 35]]);
  const scores = lines.map(lineScore);
  const best = Math.max(...scores);
  const w = scores.map((s) => Math.exp(-Math.min(best - s, 3000) / T));
  const sum = w.reduce((a, b) => a + b, 0);
  let x = Math.random() * sum;
  for (let i = 0; i < lines.length; i++) {
    x -= w[i];
    if (x <= 0) return lines[i].pv[0];
  }
  return lines[0].pv[0];
}

// Реплики бота, как в chess.com.
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
export const SAY = {
  start: (b: Bot) =>
    pick([`Привет, я ${b.name}! Сыграем?`, `Я ${b.name}. Удачи!`, `Привет! Посмотрим, кто кого.`]),
  botTakes: () => pick(['Спасибо за подарок!', 'Ням! Это моё.', 'Ой, а это кто тут без защиты?', 'Беру, раз дают.']),
  userTakes: () => pick(['Ай! Не заметил…', 'Хороший ход!', 'Ну ничего, отыграюсь.', 'Ох, больно.']),
  botCheck: () => pick(['Шах!', 'Осторожно — шах!', 'Король в опасности!']),
  userCheck: () => pick(['Ой, шах…', 'Убегаю!', 'Неприятно.']),
  botWins: () => pick(['Хорошая игра! Попробуешь ещё?', 'Мат! Разбери партию — станешь сильнее.']),
  userWins: () => pick(['Ты победил! Отличная партия.', 'Сдаюсь перед мастером!', 'Браво! Ты меня обыграл.']),
  draw: () => pick(['Ничья — тоже результат.', 'Боевая ничья!']),
  thinking: () => pick(['Хм…', 'Дай подумать…', 'Интересно…']),
};

// Задержка хода бота (мс): чтобы было время подумать. Слабые боты думают чуть дольше.
export function botDelay(speed: 'fast' | 'normal' | 'slow', elo: number) {
  const base = speed === 'fast' ? [500, 900] : speed === 'slow' ? [3000, 4500] : [1500, 2600];
  const extra = elo < 800 ? 600 : elo < 1200 ? 300 : 0;
  return base[0] + Math.random() * (base[1] - base[0]) + (speed === 'fast' ? 0 : extra);
}
