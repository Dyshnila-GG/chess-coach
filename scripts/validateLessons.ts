import { Chess } from 'chess.js';
import { LESSONS } from '../src/data/lessons';
import { analyse, lineScore } from '../src/engine/engine';
import { startNodeEngine } from './nodeEngine';

(async () => {
  await startNodeEngine();
  let bad = 0;
  for (const l of LESSONS) {
    for (const [i, st] of l.steps.entries()) {
      const tag = `${l.id}#${i}`;
      if (!st.fen) continue;
      let g: Chess;
      try { g = new Chess(st.fen); } catch (e: any) { console.log('BAD FEN', tag, e.message); bad++; continue; }
      if (st.type === 'move') {
        try {
          for (const u of st.solution) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        } catch (e: any) { console.log('ILLEGAL', tag, e.message); bad++; continue; }
        for (const a of st.accept || []) { try { new Chess(st.fen).move({ from: a.slice(0, 2), to: a.slice(2, 4) }); } catch { console.log('ILLEGAL accept', tag, a); bad++; } }
        if (st.anyMate) {
          const t = new Chess(st.fen); const m = st.solution[0]; t.move({ from: m.slice(0, 2), to: m.slice(2, 4) });
          if (!t.isCheckmate()) { console.log('NOT MATE', tag); bad++; }
        } else if (st.solution.length === 1 && !['board','pieces','notation','castling','opening-principles','king-safety'].includes(l.id)) {
          const r = await analyse({ fen: st.fen, depth: 14, multipv: 2 });
          const ok = r.lines[0]?.pv[0] === st.solution[0] || (st.accept || []).includes(r.lines[0]?.pv[0]);
          console.log(ok ? 'ok  ' : 'WARN', tag, 'best', r.lines.map((x) => x.pv[0] + ':' + lineScore(x)).join(' '), 'sol', st.solution[0]);
          if (!ok) bad++;
        }
      }
      if (st.type === 'play') {
        const r = await analyse({ fen: st.fen, depth: 16, multipv: 1 });
        console.log('play', tag, 'mate in', r.lines[0]?.mate);
      }
    }
  }
  console.log('problems:', bad);
  process.exit(0);
})();
