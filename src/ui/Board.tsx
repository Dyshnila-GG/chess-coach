import { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon } from 'react-native-svg';
import { SvgXml } from 'react-native-svg';
import { C } from '../theme';
import { PIECE_SVG } from './pieceSvgs';

export type BoardMove = { from: string; to: string; promotion?: string };
export type Arrow = { from: string; to: string; color?: string };
export type SquareMark = { square: string; color: string; icon?: string };

const FILES = 'abcdefgh';

export const PieceImg = memo(function PieceImg({ code, size }: { code: string; size: number }) {
  return <SvgXml xml={PIECE_SVG[code]} width={size} height={size} />;
});

function parseFen(fen: string): Record<string, string> {
  const out: Record<string, string> = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) c += +ch;
      else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        out[FILES[c] + (8 - r)] = color + ch.toLowerCase();
        c++;
      }
    }
  });
  return out;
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
  const [sel, setSel] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const turn = fen.split(' ')[1];

  const targets = useMemo(() => (sel ? legalMoves.filter((m) => m.from === sel) : []), [sel, legalMoves]);

  // Сбрасываем выделение, когда позиция меняется извне.
  const [lastFen, setLastFen] = useState(fen);
  if (lastFen !== fen) {
    setLastFen(fen);
    setSel(null);
    setPromo(null);
  }

  function xy(square: string) {
    const f = FILES.indexOf(square[0]);
    const r = +square[1] - 1;
    const col = orientation === 'w' ? f : 7 - f;
    const row = orientation === 'w' ? 7 - r : r;
    return { x: col * sq, y: row * sq };
  }

  function tap(square: string) {
    if (!interactive || promo) return;
    const p = pieces[square];
    if (sel) {
      const mv = targets.find((m) => m.to === square);
      if (mv) {
        if (mv.promotion) {
          setPromo({ from: sel, to: square });
          return;
        }
        setSel(null);
        onMove?.({ from: sel, to: square });
        return;
      }
    }
    if (p && p[0] === turn && legalMoves.some((m) => m.from === square)) setSel(square === sel ? null : square);
    else setSel(null);
  }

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
      const piece = pieces[name];
      const target = targets.find((m) => m.to === name);
      const coordColor = isLight ? C.dark : C.light;
      squares.push(
        <Pressable
          key={name}
          onPress={() => tap(name)}
          style={{ position: 'absolute', left: col * sq, top: row * sq, width: sq, height: sq, backgroundColor: bg }}
        >
          {checkSquare === name && <View style={[StyleSheet.absoluteFill, { backgroundColor: C.checkRed, borderRadius: sq / 2 }]} />}
          {col === 0 && (
            <Text style={[styles.coord, { color: coordColor, top: 1, left: 2, fontSize: sq * 0.2 }]}>{r + 1}</Text>
          )}
          {row === 7 && (
            <Text style={[styles.coord, { color: coordColor, bottom: 0, right: 3, fontSize: sq * 0.2 }]}>{FILES[f]}</Text>
          )}
          {piece && <PieceImg code={piece} size={sq} />}
          {target && !piece && (
            <View
              style={{
                position: 'absolute',
                left: sq * 0.35,
                top: sq * 0.35,
                width: sq * 0.3,
                height: sq * 0.3,
                borderRadius: sq,
                backgroundColor: 'rgba(0,0,0,0.18)',
              }}
            />
          )}
          {target && piece && (
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: sq,
                height: sq,
                borderRadius: sq,
                borderWidth: sq * 0.09,
                borderColor: 'rgba(0,0,0,0.18)',
              }}
            />
          )}
        </Pressable>,
      );
    }
  }

  return (
    <View style={{ width: size, height: size }}>
      {squares}
      {marks.map((m) => {
        const p = xy(m.square);
        const d = sq * 0.38;
        return (
          <View
            key={'m' + m.square}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: p.x + sq - d * 0.75,
              top: p.y - d * 0.25,
              width: d,
              height: d,
              borderRadius: d,
              backgroundColor: m.color,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1.5,
              borderColor: '#fff',
            }}
          >
            {m.icon ? <Text style={{ color: '#fff', fontSize: d * 0.55, fontWeight: '700' }}>{m.icon}</Text> : null}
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
            const p1 = `${x2},${y2}`;
            const p2 = `${ex + Math.cos(ang + Math.PI / 2) * head * 0.6},${ey + Math.sin(ang + Math.PI / 2) * head * 0.6}`;
            const p3 = `${ex + Math.cos(ang - Math.PI / 2) * head * 0.6},${ey + Math.sin(ang - Math.PI / 2) * head * 0.6}`;
            return (
              <G key={i}>
                <Circle cx={x1} cy={y1} r={sq * 0.08} fill={color} />
                <Line x1={x1} y1={y1} x2={ex} y2={ey} stroke={color} strokeWidth={sq * 0.18} strokeLinecap="round" />
                <Polygon points={`${p1} ${p2} ${p3}`} fill={color} />
              </G>
            );
          })}
        </Svg>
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
  );
}

const styles = StyleSheet.create({
  coord: { position: 'absolute', fontWeight: '700' },
  promoWrap: { backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  promoBox: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, padding: 8, gap: 6 },
  promoBtn: { backgroundColor: C.cardHi, borderRadius: 8 },
});
