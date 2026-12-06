import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Polygon, SvgXml } from 'react-native-svg';
import { C } from '../theme';
import { PIECE_SVG } from './pieceSvgs';

export type BoardMove = { from: string; to: string; promotion?: string };
export type Arrow = { from: string; to: string; color?: string };
export type SquareMark = { square: string; color: string; icon?: string };

const FILES = 'abcdefgh';
const ANIM_MS = 180;

export const PieceImg = memo(function PieceImg({ code, size }: { code: string; size: number }) {
  return <SvgXml xml={PIECE_SVG[code]} width={size} height={size} />;
});

function parseFen(fen: string): Record<string, string> {
  const out: Record<string, string> = {};
  fen
    .split(' ')[0]
    .split('/')
    .forEach((row, r) => {
      let c = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) c += +ch;
        else {
          out[FILES[c] + (8 - r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase();
          c++;
        }
      }
    });
  return out;
}

// Фигура, которая плавно приезжает с клетки from (если задана).
function PieceView({ code, x, y, size, fromX, fromY, hidden }: { code: string; x: number; y: number; size: number; fromX?: number; fromY?: number; hidden?: boolean }) {
  const tx = useSharedValue(fromX !== undefined ? fromX - x : 0);
  const ty = useSharedValue(fromY !== undefined ? fromY - y : 0);
  useEffect(() => {
    if (fromX !== undefined && fromY !== undefined) {
      tx.value = withTiming(0, { duration: ANIM_MS, easing: Easing.out(Easing.cubic) });
      ty.value = withTiming(0, { duration: ANIM_MS, easing: Easing.out(Easing.cubic) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x, top: y, width: size, height: size, opacity: hidden ? 0 : 1 }, st]}>
      <PieceImg code={code} size={size} />
    </Animated.View>
  );
}

type Props = {
  fen: string;
  size: number;
  orientation?: 'w' | 'b';
  interactive?: boolean;
  legalMoves?: { from: string; to: string; promotion?: string }[];
  onMove?: (m: BoardMove) => void;
  lastMove?: { from: string; to: string } | null;
  checkSquare?: string | null;
  arrows?: Arrow[];
  marks?: SquareMark[];
  hintSquares?: string[];
};

export function Board({
  fen,
  size,
  orientation = 'w',
  interactive = false,
  legalMoves = [],
  onMove,
  lastMove,
  checkSquare,
  arrows = [],
  marks = [],
  hintSquares = [],
}: Props) {
  const sq = size / 8;
  const pieces = useMemo(() => parseFen(fen), [fen]);
  const turn = fen.split(' ')[1];
  const [sel, setSel] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [drag, setDrag] = useState<{ from: string; code: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const touch = useRef<{ sq: string | null; x: number; y: number; dragging: boolean }>({ sq: null, x: 0, y: 0, dragging: false });
  const hoverRef = useRef<string | null>(null);
  const noAnim = useRef<string | null>(null);

  // Сброс выделения, когда позиция меняется извне.
  const [lastFen, setLastFen] = useState(fen);
  if (lastFen !== fen) {
    setLastFen(fen);
    setSel(null);
    setPromo(null);
    setDrag(null);
  }

  const targets = useMemo(() => (sel ? legalMoves.filter((m) => m.from === sel) : []), [sel, legalMoves]);

  function xy(square: string) {
    const f = FILES.indexOf(square[0]);
    const r = +square[1] - 1;
    return { x: (orientation === 'w' ? f : 7 - f) * sq, y: (orientation === 'w' ? 7 - r : r) * sq };
  }

  function sqAt(x: number, y: number): string | null {
    const col = Math.floor(x / sq);
    const row = Math.floor(y / sq);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = orientation === 'w' ? col : 7 - col;
    const r = orientation === 'w' ? 7 - row : row;
    return FILES[f] + (r + 1);
  }

  function canMoveFrom(s: string) {
    const p = pieces[s];
    return !!p && p[0] === turn && legalMoves.some((m) => m.from === s);
  }

  function tryMove(from: string, to: string, animated: boolean): boolean {
    const mv = legalMoves.find((m) => m.from === from && m.to === to);
    if (!mv) return false;
    if (mv.promotion) {
      setPromo({ from, to });
      return true;
    }
    noAnim.current = animated ? null : from + to;
    setSel(null);
    onMove?.({ from, to });
    return true;
  }

  function tap(s: string) {
    if (!interactive || promo) return;
    if (sel && sel !== s && tryMove(sel, s, true)) return;
    if (canMoveFrom(s)) setSel(s === sel ? null : s);
    else setSel(null);
  }

  function endDrag(from: string, to: string | null) {
    setDrag(null);
    setHover(null);
    hoverRef.current = null;
    if (to && to !== from && tryMove(from, to, false)) return;
    setSel(from);
  }

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(interactive && !promo)
    .minDistance(0)
    .maxPointers(1)
    .onBegin((e) => {
      touch.current = { sq: sqAt(e.x, e.y), x: e.x, y: e.y, dragging: false };
    })
    .onUpdate((e) => {
      const t = touch.current;
      if (!t.sq) return;
      if (!t.dragging) {
        if (Math.hypot(e.x - t.x, e.y - t.y) < sq * 0.18 || !canMoveFrom(t.sq)) return;
        t.dragging = true;
        setSel(t.sq);
        setDrag({ from: t.sq, code: pieces[t.sq] });
      }
      dragX.value = e.x;
      dragY.value = e.y;
      const h = sqAt(e.x, e.y);
      if (h !== hoverRef.current) {
        hoverRef.current = h;
        setHover(h);
      }
    })
    .onEnd((e) => {
      const t = touch.current;
      if (t.dragging && t.sq) endDrag(t.sq, sqAt(e.x, e.y));
      else if (t.sq) tap(t.sq);
      t.dragging = false;
      t.sq = null;
    })
    .onFinalize(() => {
      const t = touch.current;
      if (t.dragging && t.sq) endDrag(t.sq, null);
      t.dragging = false;
    });

  const dragStyle = useAnimatedStyle(() => ({
    left: dragX.value - sq * 0.65,
    top: dragY.value - sq * 1.25,
  }));

  // Откуда анимировать фигуры последнего хода (включая ладью при рокировке).
  const animFrom: Record<string, string> = {};
  if (lastMove && noAnim.current !== lastMove.from + lastMove.to) {
    animFrom[lastMove.to] = lastMove.from;
    const p = pieces[lastMove.to];
    if (p && p[1] === 'k' && Math.abs(FILES.indexOf(lastMove.from[0]) - FILES.indexOf(lastMove.to[0])) === 2) {
      const rank = lastMove.to[1];
      if (lastMove.to[0] === 'g') animFrom['f' + rank] = 'h' + rank;
      else animFrom['d' + rank] = 'a' + rank;
    }
  }
  const animKey = lastMove ? lastMove.from + lastMove.to + fen : fen;

  const squares = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const f = orientation === 'w' ? col : 7 - col;
      const r = orientation === 'w' ? 7 - row : row;
      const name = FILES[f] + (r + 1);
      const isLight = (f + r) % 2 === 1;
      let bg = isLight ? C.light : C.dark;
      if (lastMove && (lastMove.from === name || lastMove.to === name)) bg = isLight ? C.hlLight : C.hlDark;
      if (sel === name) bg = isLight ? C.hlLight : C.hlDark;
      if (hintSquares.includes(name)) bg = isLight ? '#A9D3F5' : '#6FA8DC';
      const coordColor = isLight ? C.dark : C.light;
      squares.push(
        <View key={name} style={{ position: 'absolute', left: col * sq, top: row * sq, width: sq, height: sq, backgroundColor: bg }}>
          {checkSquare === name && <View style={[StyleSheet.absoluteFill, { backgroundColor: C.checkRed }]} />}
          {col === 0 && <Text style={[styles.coord, { color: coordColor, top: 2, left: 3, fontSize: sq * 0.22 }]}>{r + 1}</Text>}
          {row === 7 && <Text style={[styles.coord, { color: coordColor, bottom: 1, right: 3, fontSize: sq * 0.22 }]}>{FILES[f]}</Text>}
        </View>,
      );
    }
  }

  const dots = targets.map((m) => {
    const p = xy(m.to);
    return pieces[m.to] ? (
      <View
        key={'t' + m.to}
        pointerEvents="none"
        style={{ position: 'absolute', left: p.x, top: p.y, width: sq, height: sq, borderRadius: sq, borderWidth: sq * 0.09, borderColor: 'rgba(0,0,0,0.14)' }}
      />
    ) : (
      <View
        key={'t' + m.to}
        pointerEvents="none"
        style={{ position: 'absolute', left: p.x + sq * 0.34, top: p.y + sq * 0.34, width: sq * 0.32, height: sq * 0.32, borderRadius: sq, backgroundColor: 'rgba(0,0,0,0.14)' }}
      />
    );
  });

  return (
    <GestureDetector gesture={pan}>
      <View style={{ width: size, height: size }} collapsable={false}>
        {squares}
        {hover && drag && (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: xy(hover).x, top: xy(hover).y, width: sq, height: sq, borderWidth: sq * 0.07, borderColor: 'rgba(255,255,255,0.75)' }}
          />
        )}
        {Object.entries(pieces).map(([s, code]) => {
          const p = xy(s);
          const fromSq = animFrom[s];
          const fp = fromSq ? xy(fromSq) : undefined;
          return (
            <PieceView
              key={s + code + (fromSq ? animKey : '')}
              code={code}
              x={p.x}
              y={p.y}
              size={sq}
              fromX={fp?.x}
              fromY={fp?.y}
              hidden={drag?.from === s}
            />
          );
        })}
        {dots}
        {marks.map((m) => {
          const p = xy(m.square);
          const d = sq * 0.4;
          return (
            <View
              key={'m' + m.square}
              pointerEvents="none"
              style={[styles.mark, { left: p.x + sq - d * 0.75, top: p.y - d * 0.25, width: d, height: d, borderRadius: d, backgroundColor: m.color }]}
            >
              {m.icon ? <Text style={{ color: '#fff', fontSize: d * 0.5, fontWeight: '900' }}>{m.icon}</Text> : null}
            </View>
          );
        })}
        {arrows.length > 0 && (
          <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
            {arrows.map((a, i) => {
              const A = xy(a.from);
              const B = xy(a.to);
              const x1 = A.x + sq / 2,
                y1 = A.y + sq / 2,
                x2 = B.x + sq / 2,
                y2 = B.y + sq / 2;
              const ang = Math.atan2(y2 - y1, x2 - x1);
              const head = sq * 0.42;
              const ex = x2 - Math.cos(ang) * head * 0.9;
              const ey = y2 - Math.sin(ang) * head * 0.9;
              const color = a.color || 'rgba(255,170,0,0.85)';
              const p2 = `${ex + Math.cos(ang + Math.PI / 2) * head * 0.6},${ey + Math.sin(ang + Math.PI / 2) * head * 0.6}`;
              const p3 = `${ex + Math.cos(ang - Math.PI / 2) * head * 0.6},${ey + Math.sin(ang - Math.PI / 2) * head * 0.6}`;
              return (
                <G key={i}>
                  <Circle cx={x1} cy={y1} r={sq * 0.08} fill={color} />
                  <Line x1={x1} y1={y1} x2={ex} y2={ey} stroke={color} strokeWidth={sq * 0.18} strokeLinecap="round" />
                  <Polygon points={`${x2},${y2} ${p2} ${p3}`} fill={color} />
                </G>
              );
            })}
          </Svg>
        )}
        {drag && (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: sq * 1.3, height: sq * 1.3 }, dragStyle]}>
            <PieceImg code={drag.code} size={sq * 1.3} />
          </Animated.View>
        )}
        {promo && (
          <View style={[StyleSheet.absoluteFill, styles.promoWrap]}>
            <View style={styles.promoBox}>
              {['q', 'r', 'b', 'n'].map((t) => (
                <Pressable
                  key={t}
                  style={styles.promoBtn}
                  onPress={() => {
                    const p = promo;
                    setPromo(null);
                    setSel(null);
                    noAnim.current = p.from + p.to;
                    onMove?.({ from: p.from, to: p.to, promotion: t });
                  }}
                >
                  <PieceImg code={turn + t} size={sq * 1.2} />
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setPromo(null)}>
              <Text style={{ color: '#fff', marginTop: 12, fontSize: 15 }}>Отмена</Text>
            </Pressable>
          </View>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  coord: { position: 'absolute', fontWeight: '700' },
  mark: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#fff' },
  promoWrap: { backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  promoBox: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, padding: 8, gap: 6 },
  promoBtn: { backgroundColor: C.cardHi, borderRadius: 8 },
});
