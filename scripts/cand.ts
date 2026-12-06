import { Chess } from 'chess.js';
import { analyse, lineScore } from '../src/engine/engine';
import { startNodeEngine } from './nodeEngine';
const C: [string, string, string][] = [
  ['double', 'r3k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'd1a4'],
  ['skewer', '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', 'a1e1'],
  ['disc', '4q1k1/5ppp/8/8/4N3/8/5PPP/4R1K1 w - - 0 1', 'e4f6'],
  ['scholar1', 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', 'g7g6'],
  ['scholar2', 'r1bqkbnr/pppp1p1p/2n3p1/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 1 4', 'g8f6'],
  ['promote', 'k7/4P3/8/8/8/8/8/K7 w - - 0 1', 'e7e8q'],
  ['square', '7k/8/8/p7/8/8/8/5K2 w - - 0 1', 'f1e2'],
  ['opp', '4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', ''],
  ['double2', '6k1/5ppp/8/1n6/8/8/5PPP/3Q2K1 w - - 0 1', ''],
  ['pinwin', '4k3/8/2n5/8/8/8/8/1B2K3 w - - 0 1', ''],
];
(async () => {
  await startNodeEngine();
  for (const [n, f, s] of C) {
    try { new Chess(f); } catch (e: any) { console.log(n, 'BAD', e.message); continue; }
    const r = await analyse({ fen: f, depth: 16, multipv: 4 });
    console.log(n, 'want', s, '|', r.lines.map((l) => l.pv[0] + ':' + lineScore(l)).join(' '));
  }
  process.exit(0);
})();
