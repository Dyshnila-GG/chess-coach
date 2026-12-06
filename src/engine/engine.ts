// Мост к Stockfish, который работает в скрытом WebView (см. EngineHost.tsx и engine/index.html).

export type PvLine = { multipv: number; depth: number; cp?: number; mate?: number; pv: string[] };
export type EngineResult = { bestmove: string | null; lines: PvLine[] };
export type Job = { fen: string; depth?: number; movetime?: number; multipv?: number; elo?: number };

type Pending = { resolve: (r: EngineResult) => void; reject: (e: Error) => void };

let send: ((js: string) => void) | null = null;
let ready = false;
let readyWaiters: (() => void)[] = [];
let nextId = 1;
const pending = new Map<number, Pending>();
let lastError: string | null = null;

export function attachSender(fn: ((js: string) => void) | null) {
  send = fn;
  if (!fn) ready = false;
}

export function handleEngineMessage(raw: string) {
  let m: any;
  try {
    m = JSON.parse(raw);
  } catch {
    return;
  }
  if (m.type === 'ready') {
    ready = true;
    lastError = null;
    readyWaiters.forEach((w) => w());
    readyWaiters = [];
  } else if (m.type === 'result') {
    const p = pending.get(m.id);
    if (p) {
      pending.delete(m.id);
      p.resolve({ bestmove: m.bestmove, lines: m.lines || [] });
    }
  } else if (m.type === 'error') {
    lastError = m.msg;
  }
}

export function engineError() {
  return lastError;
}

export function isEngineReady() {
  return ready;
}

function waitReady(timeoutMs = 20000): Promise<void> {
  if (ready) return Promise.resolve();
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(lastError || 'Движок не запустился')), timeoutMs);
    readyWaiters.push(() => {
      clearTimeout(t);
      res();
    });
  });
}

export async function analyse(job: Job): Promise<EngineResult> {
  await waitReady();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const payload = JSON.stringify({ id, ...job });
    send?.(`window.__job(${JSON.stringify(payload)});true;`);
  });
}

export function newGame() {
  send?.(`window.__job(${JSON.stringify(JSON.stringify({ type: 'newgame' }))});true;`);
}

// Оценка линии в сантипешках с точки зрения стороны, которая ходит.
export function lineScore(l: PvLine | undefined): number {
  if (!l) return 0;
  if (l.mate !== undefined && l.mate !== null) {
    if (l.mate === 0) return -10000;
    return l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10;
  }
  return l.cp ?? 0;
}
