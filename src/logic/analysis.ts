import { Chess, Move } from 'chess.js';
import { analyse, lineScore } from '../engine/engine';

export type MoveLabel = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'miss';

export const LABEL_RU: Record<MoveLabel, string> = {
  best: 'Лучший',
  excellent: 'Отлично',
  good: 'Хорошо',
  inaccuracy: 'Неточность',
  mistake: 'Ошибка',
  blunder: 'Зевок',
  miss: 'Промах',
};

export const LABEL_ICON: Record<MoveLabel, string> = {
  best: '★',
  excellent: '!',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
  miss: '✗',
};

export type AnalyzedMove = {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  bestUci: string | null;
  bestSan: string | null;
  bestPv: string[]; // в SAN, до 6 полуходов
  evalBefore: number; // с точки зрения белых, сантипешки
  evalAfter: number;
  winBefore: number; // шансы ходившего, %
  winAfter: number;
  drop: number;
  label: MoveLabel;
  tags: string[];
};

export type Weakness = { key: string; title: string; advice: string; count: number; lessons: string[]; plies: number[] };

export type GameAnalysis = {
  version: 1;
  depth: number;
  userColor: 'w' | 'b';
  moves: AnalyzedMove[];
  evals: number[];
  accuracy: { w: number; b: number };
  userCounts: Record<MoveLabel, number>;
  weaknesses: Weakness[];
  summary: string;
};

// Описание слабых мест и уроков, которые их закрывают (id уроков — в data/lessons.ts).
export const WEAKNESS_INFO: Record<string, { title: string; advice: string; lessons: string[] }> = {
  hanging: {
    title: 'Зевки фигур',
    advice: 'После твоего хода соперник мог забрать материал. Перед каждым ходом спроси себя: что он может взять или чем дать шах?',
    lessons: ['blunder-check', 'hanging-pieces'],
  },
  missed_capture: {
    title: 'Не забираешь то, что отдают',
    advice: 'Соперник оставлял фигуры без защиты, а ты их не брал. Каждый ход смотри: какие его фигуры не защищены?',
    lessons: ['hanging-pieces', 'piece-values'],
  },
  missed_mate: {
    title: 'Пропущенный мат',
    advice: 'Был мат, а ты сыграл другой ход. Всегда сначала проверяй все шахи.',
    lessons: ['mate-in-1', 'back-rank'],
  },
  fork: {
    title: 'Попадаешь под вилки',
    advice: 'Соперник нападал одной фигурой сразу на две твои. Особенно опасен конь: смотри, куда он может прыгнуть.',
    lessons: ['fork'],
  },
  pin: {
    title: 'Связки',
    advice: 'Твоя фигура была связана и не могла уйти. Не ставь короля и ферзя на одну линию с фигурой соперника.',
    lessons: ['pin'],
  },
  allowed_mate: {
    title: 'Безопасность короля',
    advice: 'Ты разрешил сопернику поставить мат или создать матовую атаку. Держи короля прикрытым пешками.',
    lessons: ['king-safety', 'back-rank'],
  },
  opening: {
    title: 'Дебютные принципы',
    advice: 'В начале партии выводи коней и слонов, занимай центр, не ходи одной фигурой дважды и не выводи ферзя рано.',
    lessons: ['opening-principles'],
  },
  no_castle: {
    title: 'Король в центре',
    advice: 'Ты не сделал рокировку или ходил королём в начале партии. Рокируй в первые 10 ходов.',
    lessons: ['king-safety', 'castling'],
  },
  stalemate: {
    title: 'Пат вместо победы',
    advice: 'Ты был на голову сильнее, но отдал ничью патом. Перед ходом проверяй, остался ли у короля соперника хотя бы один ход.',
    lessons: ['stalemate', 'mate-queen', 'mate-ladder'],
  },
  conversion: {
    title: 'Не доводишь выигрыш',
    advice: 'У тебя было большое преимущество, но партия не выиграна. Учи технику мата и размены, когда ты впереди.',
    lessons: ['mate-ladder', 'mate-queen', 'converting'],
  },
};

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export function winPct(cp: number) {
  const c = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

function moveAccuracy(drop: number) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
}

function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  try {
    const g = new Chess(fen);
    return g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}

function pvToSan(fen: string, pv: string[], n = 6): string[] {
  const g = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, n)) {
    try {
      out.push(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
    } catch {
      break;
    }
  }
  return out;
}

// Сколько ценных фигур (конь и выше, или король) атакует фигура на square после хода.
function forkTargets(g: Chess, square: string, attackerColor: 'w' | 'b') {
  const victim = attackerColor === 'w' ? 'b' : 'w';
  let n = 0;
  for (const row of g.board()) {
    for (const p of row) {
      if (!p || p.color !== victim || p.type === 'p') continue;
      const atk = g.attackers(p.square, attackerColor);
      if (atk.includes(square as any)) n++;
    }
  }
  return n;
}

export async function analyzeGame(
  sanMoves: string[],
  userColor: 'w' | 'b',
  result: 'win' | 'loss' | 'draw',
  reason: string,
  onProgress?: (done: number, total: number) => void,
): Promise<GameAnalysis> {
  const depth = sanMoves.length > 100 ? 10 : 11;
  const g = new Chess();
  const fens: string[] = [g.fen()];
  const verbose: Move[] = [];
  for (const s of sanMoves) {
    verbose.push(g.move(s));
    fens.push(g.fen());
  }

  const evals: number[] = [];
  const bestUci: (string | null)[] = [];
  const pvs: string[][] = [];
  const mateFor: (number | null)[] = [];
  for (let i = 0; i < fens.length; i++) {
    const pos = new Chess(fens[i]);
    const stm = pos.turn();
    if (pos.isCheckmate()) {
      evals.push(stm === 'w' ? -10000 : 10000);
      bestUci.push(null);
      pvs.push([]);
      mateFor.push(null);
    } else if (pos.isDraw() || pos.isStalemate()) {
      evals.push(0);
      bestUci.push(null);
      pvs.push([]);
      mateFor.push(null);
    } else {
      const r = await analyse({ fen: fens[i], depth, multipv: 1 });
      const s = lineScore(r.lines[0]);
      evals.push(stm === 'w' ? s : -s);
      bestUci.push(r.bestmove || r.lines[0]?.pv?.[0] || null);
      pvs.push(r.lines[0]?.pv || []);
      mateFor.push(r.lines[0]?.mate ?? null);
    }
    onProgress?.(i + 1, fens.length);
  }

  const moves: AnalyzedMove[] = [];
  const accSum = { w: 0, b: 0 };
  const accN = { w: 0, b: 0 };
  for (let i = 0; i < verbose.length; i++) {
    const m = verbose[i];
    const color = m.color as 'w' | 'b';
    const sign = color === 'w' ? 1 : -1;
    const before = evals[i] * sign;
    const after = evals[i + 1] * sign;
    const winBefore = winPct(before);
    const winAfter = winPct(after);
    const drop = Math.max(0, winBefore - winAfter);
    const uci = m.from + m.to + (m.promotion || '');
    let label: MoveLabel;
    if (uci === bestUci[i] || drop < 1) label = uci === bestUci[i] ? 'best' : 'excellent';
    else if (drop < 2.5) label = 'excellent';
    else if (drop < 5) label = 'good';
    else if (drop < 10) label = 'inaccuracy';
    else if (drop < 20) label = 'mistake';
    else label = 'blunder';

    // Промах: соперник перед этим ошибся, а ты не воспользовался, хотя сам не проиграл.
    const prev = moves[i - 1];
    if ((label === 'mistake' || label === 'blunder') && prev && (prev.label === 'mistake' || prev.label === 'blunder') && winAfter >= 40) {
      label = 'miss';
    }

    const tags: string[] = [];
    if (drop >= 10) {
      // Соперник после хода может что-то забрать.
      const reply = bestUci[i + 1];
      if (reply) {
        const g2 = new Chess(fens[i + 1]);
        try {
          const rm = g2.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
          if (rm.captured && VAL[rm.captured] >= 3) tags.push('hanging');
          if (forkTargets(g2, rm.to, rm.color as 'w' | 'b') >= 2 && rm.piece !== 'k') tags.push('fork');
        } catch {}
      }
      // Был выигрыш материала, а ход его пропустил.
      const best = bestUci[i];
      if (best && best !== uci) {
        const g3 = new Chess(fens[i]);
        try {
          const bm = g3.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
          if (bm.captured && VAL[bm.captured] >= 3 && !(m.captured && VAL[m.captured] >= VAL[bm.captured])) tags.push('missed_capture');
        } catch {}
      }
      const mf = mateFor[i];
      if (mf !== null && mf > 0 && !(evals[i + 1] * sign >= 9000)) tags.push('missed_mate');
      if (after <= -9000 && before > -9000) tags.push('allowed_mate');
    }

    const acc = moveAccuracy(drop);
    accSum[color] += acc;
    accN[color]++;

    moves.push({
      ply: i,
      san: m.san,
      uci,
      color,
      bestUci: bestUci[i],
      bestSan: uciToSan(fens[i], bestUci[i]),
      bestPv: pvToSan(fens[i], pvs[i]),
      evalBefore: evals[i],
      evalAfter: evals[i + 1],
      winBefore,
      winAfter,
      drop,
      label,
      tags,
    });
  }

  // Общие привычки по всей партии (только ходы пользователя).
  const userMoves = moves.filter((m) => m.color === userColor);
  const gameTags: { key: string; ply: number }[] = [];
  const movedFrom = new Map<string, number>();
  let castled = false;
  userMoves.forEach((am, idx) => {
    const v = verbose[am.ply];
    const n = idx + 1;
    if (v.san.startsWith('O-O')) castled = true;
    if (n <= 8 && !v.captured) {
      if (v.piece === 'q' && n <= 4) gameTags.push({ key: 'opening', ply: am.ply });
      if (v.piece === 'n' && /^[ah][36]$/.test(v.to)) gameTags.push({ key: 'opening', ply: am.ply });
      if (movedFrom.has(v.from) && v.piece !== 'p' && v.piece !== 'k') gameTags.push({ key: 'opening', ply: am.ply });
      movedFrom.set(v.to, n);
    }
    if (v.piece === 'k' && !v.san.startsWith('O-O') && !castled && n <= 15) gameTags.push({ key: 'no_castle', ply: am.ply });
  });
  if (!castled && userMoves.length >= 15 && !gameTags.some((t) => t.key === 'no_castle')) {
    gameTags.push({ key: 'no_castle', ply: userMoves[Math.min(11, userMoves.length - 1)].ply });
  }
  const bestUserWin = Math.max(0, ...userMoves.slice(5).map((m) => m.winAfter));
  if (result === 'draw' && reason === 'stalemate') {
    const lastUser = userMoves[userMoves.length - 1];
    if (lastUser && lastUser.winBefore >= 90) gameTags.push({ key: 'stalemate', ply: lastUser.ply });
  } else if (result !== 'win' && bestUserWin >= 92) {
    const peak = userMoves.find((m) => m.winAfter >= 92);
    gameTags.push({ key: 'conversion', ply: peak ? peak.ply : 0 });
  }

  const byKey = new Map<string, number[]>();
  for (const am of userMoves) for (const t of am.tags) byKey.set(t, [...(byKey.get(t) || []), am.ply]);
  for (const t of gameTags) byKey.set(t.key, [...(byKey.get(t.key) || []), t.ply]);
  const weight: Record<string, number> = { stalemate: 5, conversion: 4, allowed_mate: 3, missed_mate: 3, hanging: 2, fork: 2 };
  const weaknesses: Weakness[] = [...byKey.entries()]
    .map(([key, plies]) => {
      const info = WEAKNESS_INFO[key];
      const uniq = [...new Set(plies)];
      return { key, title: info.title, advice: info.advice, lessons: info.lessons, count: key === 'opening' ? 1 : uniq.length, plies: uniq };
    })
    .sort((a, b) => b.count * (weight[b.key] || 1) - a.count * (weight[a.key] || 1));

  const userCounts = { best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, miss: 0 } as Record<MoveLabel, number>;
  userMoves.forEach((m) => userCounts[m.label]++);

  const accuracy = {
    w: accN.w ? Math.round(accSum.w / accN.w) : 0,
    b: accN.b ? Math.round(accSum.b / accN.b) : 0,
  };

  const parts: string[] = [];
  parts.push(`Твоя точность ${accuracy[userColor]}%.`);
  const bad = userCounts.blunder + userCounts.mistake + userCounts.miss;
  if (bad === 0) parts.push('Серьёзных ошибок нет, отличная партия!');
  else parts.push(`Зевков: ${userCounts.blunder}, ошибок: ${userCounts.mistake}, промахов: ${userCounts.miss}.`);
  if (weaknesses[0]) parts.push(`Главное, над чем работать: ${weaknesses[0].title.toLowerCase()}.`);

  return {
    version: 1,
    depth,
    userColor,
    moves,
    evals,
    accuracy,
    userCounts,
    weaknesses,
    summary: parts.join(' '),
  };
}
