import { Chess } from 'chess.js';
import { analyse, EngineResult, lineScore } from '../engine/engine';
import { MoveLabel, winPct } from './analysis';

// Тренер: оценивает каждый ход пользователя и объясняет простыми словами.

const NAME_ACC: Record<string, string> = { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' };
const NAME: Record<string, string> = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export type CoachVerdict = {
  label: MoveLabel;
  title: string;
  text: string;
  bestUci: string | null;
  bestSan: string | null;
  serious: boolean; // ошибка или зевок — предложить вернуть ход
};

function apply(g: Chess, u: string) {
  return g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
}

function san(fen: string, u: string | null) {
  if (!u) return null;
  try {
    return apply(new Chess(fen), u).san;
  } catch {
    return null;
  }
}

function scoreFor(res: EngineResult) {
  return lineScore(res.lines[0]);
}

// Разбор только что сделанного хода. before — анализ позиции до хода (multipv), after — после.
export function explainMove(fenBefore: string, uci: string, before: EngineResult, after: EngineResult, fenAfter: string): CoachVerdict {
  const bestUci = before.lines[0]?.pv?.[0] || before.bestmove;
  const bestSan = san(fenBefore, bestUci);
  const sBefore = scoreFor(before); // для ходившего
  const afterPos = new Chess(fenAfter);
  const sAfter = afterPos.isCheckmate() ? 10000 : afterPos.isDraw() ? 0 : -scoreFor(after); // переводим к ходившему
  const drop = Math.max(0, winPct(sBefore) - winPct(sAfter));

  let label: MoveLabel;
  if (uci === bestUci || drop < 1) label = uci === bestUci ? 'best' : 'excellent';
  else if (drop < 2.5) label = 'excellent';
  else if (drop < 5) label = 'good';
  else if (drop < 10) label = 'inaccuracy';
  else if (drop < 20) label = 'mistake';
  else label = 'blunder';

  if (afterPos.isCheckmate()) return { label: 'best', title: 'Мат!', text: 'Отличная работа — партия выиграна.', bestUci, bestSan, serious: false };

  const g = new Chess(fenBefore);
  const mv = apply(g, uci);
  const reasons: string[] = [];

  if (drop >= 5) {
    // 1) Что соперник может сделать после хода
    const reply = after.lines[0]?.pv?.[0];
    if (reply) {
      const g2 = new Chess(fenAfter);
      try {
        const rm = apply(g2, reply);
        if (after.lines[0]?.mate && after.lines[0].mate > 0) {
          reasons.push(`Теперь у соперника есть мат: начинается с ${rm.san}.`);
        } else if (rm.captured && VAL[rm.captured] >= 3) {
          reasons.push(`После этого хода соперник забирает твоего ${NAME_ACC[rm.captured]} на ${rm.to} (${rm.san}).`);
        } else if (g2.inCheck()) {
          reasons.push(`Соперник отвечает ${rm.san} с шахом и получает преимущество.`);
        } else {
          reasons.push(`Соперник отвечает ${rm.san}, и твоя позиция ухудшается.`);
        }
      } catch {}
    }
    // 2) Что было лучше
    if (bestUci && bestUci !== uci) {
      const g3 = new Chess(fenBefore);
      try {
        const bm = apply(g3, bestUci);
        const mateLine = before.lines[0]?.mate;
        if (mateLine && mateLine > 0) reasons.push(`Здесь был мат в ${mateLine}: ${bestSan}!`);
        else if (bm.captured && VAL[bm.captured] >= 3 && !(mv.captured && VAL[mv.captured] >= VAL[bm.captured]))
          reasons.push(`Можно было забрать ${NAME_ACC[bm.captured]}: ${bestSan}.`);
        else reasons.push(`Лучше было ${bestSan}.`);
      } catch {}
    }
  }

  const praise: Record<string, string[]> = {
    best: ['Лучший ход!', 'Именно так сыграл бы движок.', 'Точно!'],
    excellent: ['Отличный ход.', 'Очень хорошо.'],
    good: ['Хороший ход.', 'Неплохо.'],
  };
  const titles: Record<MoveLabel, string> = {
    best: 'Лучший ход',
    excellent: 'Отлично',
    good: 'Хорошо',
    inaccuracy: 'Неточность',
    mistake: 'Ошибка',
    blunder: 'Зевок',
    miss: 'Промах',
  };

  let text: string;
  if (label === 'best' || label === 'excellent' || label === 'good') {
    const p = praise[label];
    text = p[Math.floor(Math.random() * p.length)];
    if (mv.san.startsWith('O-O')) text += ' Рокировка — король в безопасности.';
    else if (mv.captured && VAL[mv.captured] >= 3) text += ` Ты забрал ${NAME_ACC[mv.captured]}.`;
    else if ((mv.piece === 'n' || mv.piece === 'b') && /[18]$/.test(mv.from)) text += ' Фигура вышла в игру.';
    if (label === 'good' && bestSan && bestUci !== uci) text += ` Ещё сильнее было ${bestSan}.`;
  } else {
    text = reasons.join(' ') || (bestSan ? `Лучше было ${bestSan}.` : '');
  }

  return { label, title: titles[label], text, bestUci, bestSan, serious: label === 'mistake' || label === 'blunder' };
}

// Угроза соперника в текущей позиции: что он сделал бы, если бы ходил сейчас.
export async function findThreat(fen: string): Promise<string | null> {
  const g = new Chess(fen);
  if (g.inCheck()) return 'Тебе шах — сначала защити короля.';
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const flipped = parts.join(' ');
  let fg: Chess;
  try {
    fg = new Chess(flipped);
  } catch {
    return null;
  }
  if (fg.inCheck()) return null;
  const r = await analyse({ fen: flipped, depth: 8, multipv: 1 });
  const line = r.lines[0];
  const u = line?.pv?.[0];
  if (!u) return null;
  try {
    const m = apply(new Chess(flipped), u);
    if (line.mate && line.mate > 0 && line.mate <= 2) return `Осторожно: соперник угрожает матом (${m.san}).`;
    if (m.captured && VAL[m.captured] >= 3) {
      const curEval = -lineScore((await analyse({ fen, depth: 8, multipv: 1 })).lines[0]); // с точки зрения соперника
      if (lineScore(line) - curEval >= 150) return `Осторожно: соперник угрожает забрать твоего ${NAME_ACC[m.captured]} на ${m.to}.`;
    }
  } catch {}
  return null;
}

export { NAME };
