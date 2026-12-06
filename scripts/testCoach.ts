import { Chess } from 'chess.js';
import { analyse } from '../src/engine/engine';
import { explainMove, findThreat } from '../src/logic/coach';
import { startNodeEngine } from './nodeEngine';
(async () => {
  await startNodeEngine();
  const cases: [string, string][] = [
    ['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'f1c4'],
    ['r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'f1a6'],
    ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'h5h4'],
    ['rnbqkb1r/ppp2ppp/3p1n2/4N3/4P3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4', 'd2d4'],
  ];
  for (const [fen, u] of cases) {
    const b = await analyse({ fen, depth: 12, multipv: 3 });
    const g = new Chess(fen); g.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
    const a = await analyse({ fen: g.fen(), depth: 12, multipv: 1 });
    console.log(u, JSON.stringify(explainMove(fen, u, b, a, g.fen())));
  }
  console.log('threat:', await findThreat('rnbqkb1r/ppp2ppp/3p1n2/4N3/4P3/8/PPPP1PPP/RNBQKB1R w KQkq - 0 4'));
  process.exit(0);
})();
