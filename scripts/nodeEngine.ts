// Тестовый движок для Node: подключает Stockfish к src/engine/engine.ts вместо WebView.
import fs from 'fs';
import path from 'path';
import { attachSender, handleEngineMessage } from '../src/engine/engine';

export async function startNodeEngine() {
  const H = require(path.resolve(__dirname, '../engine/sf.js'));
  const b64 = fs.readFileSync(path.resolve(__dirname, '../engine/wasm.js'), 'utf8');
  const wasmBinary = Buffer.from(b64.slice(b64.indexOf('"') + 1, b64.lastIndexOf('"')), 'base64');
  let cur: any = null;
  let lines: Record<number, any> = {};
  const queue: any[] = [];
  let cmd: (c: string) => void = () => {};
  function onLine(l: string) {
    if (!cur) return;
    if (l.startsWith('info') && l.includes(' pv ') && l.includes(' score ')) {
      const t = l.split(' ');
      const o: any = { multipv: 1 };
      for (let i = 0; i < t.length; i++) {
        if (t[i] === 'depth') o.depth = +t[i + 1];
        else if (t[i] === 'multipv') o.multipv = +t[i + 1];
        else if (t[i] === 'score') t[i + 1] === 'cp' ? (o.cp = +t[i + 2]) : (o.mate = +t[i + 2]);
        else if (t[i] === 'pv') { o.pv = t.slice(i + 1); break; }
      }
      lines[o.multipv] = o;
    } else if (l.startsWith('info') && l.includes('score mate 0')) {
      lines[1] = { multipv: 1, depth: 0, mate: 0, pv: [] };
    } else if (l.startsWith('bestmove')) {
      const bm = l.split(' ')[1];
      const job = cur; cur = null;
      handleEngineMessage(JSON.stringify({ type: 'result', id: job.id, bestmove: bm === '(none)' ? null : bm, lines: Object.values(lines).sort((a: any, b: any) => a.multipv - b.multipv) }));
      setTimeout(next, 0);
    }
  }
  function next() {
    if (cur || !queue.length) return;
    cur = queue.shift(); lines = {};
    cmd('setoption name MultiPV value ' + (cur.multipv || 1));
    if (cur.elo) { cmd('setoption name UCI_LimitStrength value true'); cmd('setoption name UCI_Elo value ' + cur.elo); }
    else cmd('setoption name UCI_LimitStrength value false');
    cmd('position fen ' + cur.fen);
    cmd(cur.movetime ? 'go movetime ' + cur.movetime : 'go depth ' + (cur.depth || 10));
  }
  const m = await H()({ wasmBinary, locateFile: (f: string) => f, listener: onLine });
  await new Promise<void>((res) => { const w = () => (m._isReady && !m._isReady() ? setTimeout(w, 10) : res()); w(); });
  const q: string[] = [];
  const o = (e: string) => m.ccall('command', null, ['string'], [e], { async: false });
  const a = () => { while (q.length && (!m._isSearching || !m._isSearching())) o(q.shift()!); };
  m.onDoneSearching = a;
  cmd = (e: string) => { e = e.trim(); if (e.startsWith('go') || e.startsWith('setoption')) q.push(e); else o(e); a(); };
  cmd('uci'); cmd('isready');
  attachSender((js: string) => {
    const mm = js.match(/window\.__job\((.*)\);true;$/s);
    if (!mm) return;
    const j = JSON.parse(JSON.parse(mm[1]));
    if (j.type) return;
    queue.push(j); next();
  });
  handleEngineMessage(JSON.stringify({ type: 'ready' }));
}
