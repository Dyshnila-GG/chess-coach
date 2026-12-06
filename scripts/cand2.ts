import { Chess } from 'chess.js';
import { analyse, lineScore } from '../src/engine/engine';
import { startNodeEngine } from './nodeEngine';
(async () => {
  await startNodeEngine();
  for (const [f] of [['r3k3/8/8/8/Q7/8/8/4K3 b - - 1 1'], ['r3k3/8/8/7Q/8/8/8/4K3 b - - 1 1'], ['k7/8/1q6/8/8/8/6B1/K7 w - - 0 1'], ['3k4/8/8/2r1q3/8/8/3N4/K7 w - - 0 1'], ['6k1/8/8/2r3n1/8/8/8/K2Q4 w - - 0 1']]) {
    const g = new Chess(f);
    const r = await analyse({ fen: f, depth: 16, multipv: 3 });
    console.log(f, '|', r.lines.map((l) => l.pv[0] + ':' + lineScore(l)).join(' '));
  }
  process.exit(0);
})();
