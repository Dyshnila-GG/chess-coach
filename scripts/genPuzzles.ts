// Генератор задач: боты играют друг с другом, движок ищет моменты, где после ошибки
// есть единственный выигрывающий ход. Результат: src/data/puzzles.json.
// Запуск: npx tsx scripts/genPuzzles.ts 150
import { Chess } from 'chess.js';
import fs from 'fs';
import path from 'path';
import { botMove } from '../src/engine/bot';
import { analyse, lineScore } from '../src/engine/engine';
import { startNodeEngine } from './nodeEngine';

type Puzzle = { id: string; fen: string; lastMove: string; solution: string[]; theme: string; rating: number };
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

function forkCount(g: Chess, sq: string, color: 'w' | 'b') {
  const victim = color === 'w' ? 'b' : 'w';
  let n = 0;
  for (const row of g.board())
    for (const p of row) {
      if (!p || p.color !== victim || p.type === 'p') continue;
      if (g.attackers(p.square, color).includes(sq as any)) n++;
    }
  return n;
}

function mv(g: Chess, u: string) {
  return g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
}

async function uniqueBest(fen: string, depth = 14) {
  const r = await analyse({ fen, depth, multipv: 2 });
  const [a, b] = r.lines;
  if (!a || !a.pv?.length) return null;
  const sa = lineScore(a);
  const sb = b ? lineScore(b) : -99999;
  return { move: a.pv[0], score: sa, second: sb, mate: a.mate, secondMate: b?.mate, pv: a.pv };
}

(async () => {
  await startNodeEngine();
  const N = +(process.argv[2] || 100);
  const out: Puzzle[] = [];
  const seen = new Set<string>();
  for (let gi = 0; gi < N; gi++) {
    const g = new Chess();
    const eloW = 300 + Math.floor(Math.random() * 1300);
    const eloB = 300 + Math.floor(Math.random() * 1300);
    let prevEval = 0; // оценка с точки зрения белых
    while (!g.isGameOver() && g.history().length < 140) {
      const fenBefore = g.fen();
      const uci = await botMove(fenBefore, g.turn() === 'w' ? eloW : eloB);
      if (!uci) break;
      mv(g, uci);
      if (g.isGameOver() || g.history().length < 6) continue;
      const fen = g.fen();
      const stm = g.turn();
      const u = await uniqueBest(fen);
      if (!u) continue;
      const evalW = stm === 'w' ? u.score : -u.score;
      const swingForStm = (stm === 'w' ? evalW - prevEval : prevEval - evalW);
      prevEval = evalW;
      const key = fen.split(' ').slice(0, 2).join(' ');
      if (seen.has(key)) continue;
      const isMate = u.mate !== undefined && u.mate !== null && u.mate > 0 && u.mate <= 3;
      const unique = isMate ? !(u.secondMate && u.secondMate > 0) : u.score >= 200 && u.score <= 2500 && u.score - u.second >= 200;
      const matesOnly = process.argv[5] === 'mates';
      if (!unique || (!isMate && (matesOnly || swingForStm < 150))) continue;

      // Решение: ход, ответ соперника, ход… Для мата — вся матовая линия; иначе 1–2 хода.
      const sol: string[] = [];
      const pg = new Chess(fen);
      let ok = true;
      const maxUser = isMate ? u.mate! : 2;
      for (let k = 0; k < maxUser; k++) {
        const b = k === 0 ? u : await uniqueBest(pg.fen());
        if (!b) { ok = false; break; }
        if (k > 0) {
          const uniq = b.mate && b.mate > 0 ? !(b.secondMate && b.secondMate > 0) : b.score - b.second >= 250;
          const m = new Chess(pg.fen()).move({ from: b.move.slice(0, 2), to: b.move.slice(2, 4), promotion: b.move[4] });
          if (!uniq || (!isMate && !m.captured)) break;
        }
        sol.push(b.move);
        mv(pg, b.move);
        if (pg.isGameOver()) break;
        if (k < maxUser - 1) {
          const rep = await analyse({ fen: pg.fen(), depth: 12, multipv: 1 });
          if (!rep.bestmove) break;
          sol.push(rep.bestmove);
          mv(pg, rep.bestmove);
        }
      }
      if (!ok || !sol.length) continue;
      if (sol.length % 2 === 0) sol.pop(); // заканчиваем ходом пользователя
      if (isMate && !pg.isCheckmate()) {
        // пересоберём pg по sol и проверим мат
        const t = new Chess(fen);
        sol.forEach((s) => mv(t, s));
        if (!t.isCheckmate()) continue;
      }

      const t = new Chess(fen);
      const first = mv(t, sol[0]);
      let theme = 'tactic';
      let rating = 1100;
      if (isMate) {
        theme = u.mate === 1 ? 'mate1' : 'mate2';
        rating = u.mate === 1 ? 500 : u.mate === 2 ? 1000 : 1400;
      } else if (forkCount(t, first.to, first.color as 'w' | 'b') >= 2 && first.piece !== 'k' && !first.captured) {
        theme = 'fork';
        rating = 900;
      } else if (first.captured && VAL[first.captured] >= 3 && sol.length === 1) {
        theme = 'hanging';
        rating = 600;
      } else if (first.captured) {
        theme = 'tactic';
        rating = 1000;
      }
      seen.add(key);
      out.push({ id: (process.argv[4] || 'p') + out.length, fen, lastMove: uci, solution: sol, theme, rating });
    }
    process.stdout.write(`game ${gi + 1}/${N}: puzzles ${out.length}\n`);
    fs.writeFileSync(path.resolve(__dirname, '../', process.argv[3] || 'src/data/puzzles.json'), JSON.stringify(out));
  }
  const file = path.resolve(__dirname, '../', process.argv[3] || 'src/data/puzzles.json');
  fs.writeFileSync(file, JSON.stringify(out));
  const byTheme: Record<string, number> = {};
  out.forEach((p) => (byTheme[p.theme] = (byTheme[p.theme] || 0) + 1));
  console.log('saved', out.length, byTheme);
  process.exit(0);
})();
