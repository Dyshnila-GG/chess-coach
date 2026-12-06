import { Chess } from 'chess.js';
import { botMove } from '../src/engine/bot';
import { analyzeGame } from '../src/logic/analysis';
import { startNodeEngine } from './nodeEngine';

(async () => {
  await startNodeEngine();
  const eloW = +(process.argv[2] || 400), eloB = +(process.argv[3] || 1500);
  const g = new Chess();
  while (!g.isGameOver() && g.history().length < 160) {
    const uci = await botMove(g.fen(), g.turn() === 'w' ? eloW : eloB);
    if (!uci) break;
    g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  const res = g.isCheckmate() ? (g.turn() === 'w' ? 'loss' : 'win') : 'draw';
  console.log('moves', g.history().length, 'result for white', res, g.pgn().slice(0, 400));
  const t = Date.now();
  const a = await analyzeGame(g.history(), 'w', res as any, g.isStalemate() ? 'stalemate' : 'checkmate');
  console.log('analysis ms', Date.now() - t);
  console.log(a.summary, a.accuracy, a.userCounts);
  console.log(a.weaknesses.map((w) => `${w.key}:${w.count}`).join(', '));
  process.exit(0);
})();
