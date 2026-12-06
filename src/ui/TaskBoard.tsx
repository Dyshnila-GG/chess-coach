import { Chess } from 'chess.js';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { analyse } from '../engine/engine';
import { C } from '../theme';
import { Arrow, Board, BoardMove } from './Board';
import { playSound } from './sounds';

function kingInCheck(g: Chess) {
  if (!g.inCheck()) return null;
  for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === g.turn()) return p.square;
  return null;
}

function apply(g: Chess, u: string) {
  return g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
}

// Доска-задача: найти ход(ы) из solution. Ответы соперника играются автоматически.
export function TaskBoard({
  fen,
  solution,
  accept = [],
  anyMate = false,
  size,
  lastMove: initialLast,
  onSolved,
  onFail,
}: {
  fen: string;
  solution: string[];
  accept?: string[];
  anyMate?: boolean;
  size: number;
  lastMove?: string;
  onSolved: (firstTry: boolean) => void;
  onFail?: () => void;
}) {
  const g = useRef(new Chess(fen));
  const userColor = useMemo(() => new Chess(fen).turn(), [fen]);
  const [pos, setPos] = useState(fen);
  const [idx, setIdx] = useState(0);
  const [last, setLast] = useState<{ from: string; to: string } | null>(
    initialLast ? { from: initialLast.slice(0, 2), to: initialLast.slice(2, 4) } : null,
  );
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [wrong, setWrong] = useState(0);
  const [hint, setHint] = useState<Arrow | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    g.current = new Chess(fen);
    setPos(fen);
    setIdx(0);
    setLast(initialLast ? { from: initialLast.slice(0, 2), to: initialLast.slice(2, 4) } : null);
    setMsg(null);
    setWrong(0);
    setHint(null);
    setDone(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, solution.join(',')]);

  function finish() {
    setDone(true);
    setHint(null);
    setMsg({ text: 'Верно!', ok: true });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSolved(wrong === 0);
  }

  function onMove(m: BoardMove) {
    if (done || busy) return;
    const uci = m.from + m.to + (m.promotion || '');
    const expected = solution[idx];
    const test = new Chess(g.current.fen());
    let mv;
    try {
      mv = apply(test, uci);
    } catch {
      return;
    }
    const isMate = test.isCheckmate();
    const correct =
      uci === expected ||
      (expected && expected.length === 5 && uci.slice(0, 4) === expected.slice(0, 4) && m.promotion === expected[4]) ||
      (idx === 0 && accept.includes(uci)) ||
      (anyMate && isMate) ||
      (isMate && idx === solution.length - 1);
    if (!correct) {
      setWrong((w) => w + 1);
      setMsg({ text: 'Не тот ход. Попробуй ещё раз.', ok: false });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      onFail?.();
      return;
    }
    const made = apply(g.current, uci);
    playSound(g.current.inCheck() ? 'check' : made.captured ? 'capture' : 'move');
    setPos(g.current.fen());
    setLast({ from: mv.from, to: mv.to });
    setHint(null);
    setMsg(null);
    const alt = uci !== expected;
    if (alt || isMate || idx + 1 >= solution.length) {
      finish();
      return;
    }
    const reply = solution[idx + 1];
    setBusy(true);
    setTimeout(() => {
      try {
        const r = apply(g.current, reply);
        playSound(g.current.inCheck() ? 'check' : r.captured ? 'capture' : 'move');
        setLast({ from: r.from, to: r.to });
        setPos(g.current.fen());
      } catch {}
      setBusy(false);
      if (idx + 2 >= solution.length) finish();
      else setIdx(idx + 2);
    }, 550);
  }

  const legal = useMemo(() => (done || busy ? [] : new Chess(pos).moves({ verbose: true })), [pos, done, busy]);
  const exp = solution[idx];

  return (
    <View>
      <Board
        fen={pos}
        size={size}
        orientation={userColor}
        interactive={!done && !busy}
        legalMoves={legal}
        onMove={onMove}
        lastMove={last}
        checkSquare={kingInCheck(new Chess(pos))}
        arrows={hint ? [hint] : []}
      />
      <View style={styles.bar}>
        {msg ? (
          <Text style={[styles.msg, { color: msg.ok ? C.green : C.red }]}>{msg.text}</Text>
        ) : (
          <Text style={styles.turn}>{userColor === 'w' ? 'Ход белых' : 'Ход чёрных'}</Text>
        )}
        {!done && wrong >= 2 && exp && (
          <Pressable style={styles.hintBtn} onPress={() => setHint({ from: exp.slice(0, 2), to: exp.slice(2, 4), color: 'rgba(91,155,213,0.9)' })}>
            <Text style={styles.hintText}>Показать ход</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

// Доиграть позицию против движка до мата.
export function PlayBoard({ fen, maxMoves, size, onSolved, goal = 'mate' }: { fen: string; maxMoves: number; size: number; onSolved: () => void; goal?: 'mate' | 'promote' }) {
  const g = useRef(new Chess(fen));
  const userColor = useMemo(() => new Chess(fen).turn(), [fen]);
  const [pos, setPos] = useState(fen);
  const [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const [moves, setMoves] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [state, setState] = useState<'play' | 'won' | 'fail'>('play');
  const [msg, setMsg] = useState('');

  function reset() {
    g.current = new Chess(fen);
    setPos(fen);
    setLast(null);
    setMoves(0);
    setState('play');
    setMsg('');
  }

  useEffect(reset, [fen]);

  async function onMove(m: BoardMove) {
    if (state !== 'play' || thinking) return;
    let mv;
    try {
      mv = g.current.move({ from: m.from, to: m.to, promotion: m.promotion });
    } catch {
      return;
    }
    playSound(g.current.inCheck() ? 'check' : mv.captured ? 'capture' : 'move');
    const n = moves + 1;
    setMoves(n);
    setPos(g.current.fen());
    setLast({ from: mv.from, to: mv.to });
    if (goal === 'promote' && mv.promotion) {
      setState('won');
      setMsg('Пешка стала ферзём!');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved();
      return;
    }
    if (g.current.isCheckmate()) {
      setState('won');
      setMsg(`Мат за ${n} ход${n % 10 === 1 && n !== 11 ? '' : n % 10 >= 2 && n % 10 <= 4 && (n < 10 || n > 20) ? 'а' : 'ов'}!`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved();
      return;
    }
    if (g.current.isStalemate()) {
      setState('fail');
      setMsg('Пат! Это ничья. Попробуй ещё раз.');
      return;
    }
    if (g.current.isDraw()) {
      setState('fail');
      setMsg('Ничья. Попробуй ещё раз.');
      return;
    }
    if (n >= maxMoves) {
      setState('fail');
      setMsg(`Не уложился в ${maxMoves} ходов. Попробуй ещё раз.`);
      return;
    }
    setThinking(true);
    try {
      const r = await analyse({ fen: g.current.fen(), depth: 10, multipv: 1 });
      await new Promise((res) => setTimeout(res, 350));
      if (r.bestmove) {
        const rm = apply(g.current, r.bestmove);
        playSound(g.current.inCheck() ? 'check' : rm.captured ? 'capture' : 'move');
        setLast({ from: rm.from, to: rm.to });
        setPos(g.current.fen());
      }
      if (g.current.isDraw()) {
        setState('fail');
        setMsg(goal === 'promote' ? 'Король соперника забрал пешку — ничья. Попробуй ещё раз.' : 'Соперник забрал фигуру — ничья. Попробуй ещё раз.');
      }
    } finally {
      setThinking(false);
    }
  }

  const legal = useMemo(() => (state !== 'play' || thinking ? [] : new Chess(pos).moves({ verbose: true })), [pos, state, thinking]);

  return (
    <View>
      <Board
        fen={pos}
        size={size}
        orientation={userColor}
        interactive={state === 'play' && !thinking}
        legalMoves={legal}
        onMove={onMove}
        lastMove={last}
        checkSquare={kingInCheck(new Chess(pos))}
      />
      <View style={styles.bar}>
        {msg ? (
          <Text style={[styles.msg, { color: state === 'won' ? C.green : C.red }]}>{msg}</Text>
        ) : (
          <Text style={styles.turn}>
            Ход {moves + 1} из {maxMoves}
          </Text>
        )}
        {thinking && <ActivityIndicator color={C.green} />}
        {state !== 'play' && state !== 'won' && (
          <Pressable style={styles.hintBtn} onPress={reset}>
            <Text style={styles.hintText}>Заново</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, minHeight: 50 },
  msg: { fontSize: 16, fontWeight: '800', flex: 1 },
  turn: { color: C.text2, fontSize: 15, fontWeight: '700', flex: 1 },
  hintBtn: { backgroundColor: C.cardHi, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  hintText: { color: C.text, fontWeight: '700' },
});
