import { Ionicons } from '@expo/vector-icons';
import { Chess } from 'chess.js';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LESSONS } from '../../data/lessons';
import { AnalyzedMove, analyzeGame, LABEL_ICON, LABEL_RU, MoveLabel } from '../../logic/analysis';
import { GameRecord, getGame, saveGame, updateProfile } from '../../store/storage';
import { C, LABEL_COLORS } from '../../theme';
import { Board } from '../../ui/Board';

const TAG_TEXT: Record<string, string> = {
  hanging: 'После этого хода соперник выигрывает материал.',
  fork: 'Соперник получает вилку: нападает сразу на две фигуры.',
  missed_capture: 'Можно было забрать незащищённую фигуру.',
  missed_mate: 'Здесь был мат!',
  allowed_mate: 'После этого хода у соперника есть мат.',
};

function fmtEval(cp: number) {
  if (Math.abs(cp) >= 9000) return cp > 0 ? '+M' : '-M';
  const v = cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export default function AnalysisScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const [game, setGame] = useState<GameRecord | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [error, setError] = useState<string | null>(null);
  const [ply, setPly] = useState(0); // сколько полуходов сделано на доске

  useEffect(() => {
    (async () => {
      const g = await getGame(id);
      if (!g) {
        setError('Партия не найдена');
        return;
      }
      setGame(g);
      if (!g.analysis) {
        try {
          const a = await analyzeGame(g.moves, g.userColor, g.result, g.reason, (d, t) => setProgress([d, t]));
          const g2 = { ...g, analysis: a };
          await saveGame(g2);
          await updateProfile((p) => {
            const wt = { ...p.weakTags };
            for (const w of a.weaknesses) wt[w.key] = (wt[w.key] || 0) + w.count;
            return { ...p, weakTags: wt };
          });
          setGame(g2);
        } catch (e: any) {
          setError(String(e?.message || e));
        }
      }
    })();
  }, [id]);

  const fens = useMemo(() => {
    if (!game) return [];
    const c = new Chess();
    const out = [c.fen()];
    for (const m of game.moves) {
      c.move(m);
      out.push(c.fen());
    }
    return out;
  }, [game]);

  if (error)
    return (
      <View style={styles.center}>
        <Text style={{ color: C.red }}>{error}</Text>
      </View>
    );
  if (!game || !game.analysis)
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.green} size="large" />
        <Text style={styles.progressText}>Анализирую партию… {Math.round((progress[0] / progress[1]) * 100)}%</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(progress[0] / progress[1]) * 100}%` }]} />
        </View>
      </View>
    );

  const a = game.analysis;
  const userColor = game.userColor;
  const cur: AnalyzedMove | undefined = ply > 0 ? a.moves[ply - 1] : undefined;
  const evalNow = a.evals[ply] ?? 0;
  const boardSize = width - 16;
  const keyPlies = a.moves.filter((m) => m.color === userColor && ['mistake', 'blunder', 'miss'].includes(m.label)).map((m) => m.ply + 1);

  const marks = cur
    ? [{ square: cur.uci.slice(2, 4), color: LABEL_COLORS[cur.label], icon: LABEL_ICON[cur.label] }]
    : [];
  const arrows =
    cur && cur.bestUci && cur.bestUci !== cur.uci && ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(cur.label)
      ? [{ from: cur.bestUci.slice(0, 2), to: cur.bestUci.slice(2, 4), color: 'rgba(129,182,76,0.9)' }]
      : [];
  const boardFen = fens[ply];
  const whitePct = Math.max(3, Math.min(97, 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, evalNow)))) - 1)));

  function nextMistake() {
    const n = keyPlies.find((p) => p > ply) ?? keyPlies[0];
    if (n) setPly(n);
  }

  const moveNo = (p: number) => `${Math.floor(p / 2) + 1}.${p % 2 ? '..' : ''}`;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={[styles.accBox, { borderColor: C.green }]}>
            <Text style={styles.accLabel}>Ты</Text>
            <Text style={styles.accVal}>{a.accuracy[userColor]}%</Text>
          </View>
          <View style={styles.accBox}>
            <Text style={styles.accLabel}>
              {game.botName} ({game.botElo})
            </Text>
            <Text style={styles.accVal}>{a.accuracy[userColor === 'w' ? 'b' : 'w']}%</Text>
          </View>
        </View>
        <Text style={styles.summary}>{a.summary}</Text>
        <View style={styles.counts}>
          {(['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder'] as MoveLabel[]).map((l) => (
            <View key={l} style={styles.countRow}>
              <View style={[styles.labelDot, { backgroundColor: LABEL_COLORS[l] }]}>
                <Text style={styles.labelDotText}>{LABEL_ICON[l]}</Text>
              </View>
              <Text style={styles.countName}>{LABEL_RU[l]}</Text>
              <Text style={[styles.countVal, { color: LABEL_COLORS[l] }]}>{a.userCounts[l]}</Text>
            </View>
          ))}
        </View>
      </View>

      {a.weaknesses.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.h2}>Над чем работать</Text>
          {a.weaknesses.slice(0, 4).map((w) => (
            <View key={w.key} style={styles.weak}>
              <Text style={styles.weakTitle}>
                {w.title}
                {w.count > 1 ? ` · ${w.count}×` : ''}
              </Text>
              <Text style={styles.weakAdvice}>{w.advice}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {w.lessons.map((lid) => {
                  const l = LESSONS.find((x) => x.id === lid);
                  if (!l) return null;
                  return (
                    <Pressable key={lid} style={styles.lessonChip} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: lid } })}>
                      <Ionicons name="school-outline" size={14} color={C.green} />
                      <Text style={styles.lessonChipText}>{l.title}</Text>
                    </Pressable>
                  );
                })}
                {w.plies[0] !== undefined && (
                  <Pressable style={[styles.lessonChip, { borderColor: C.border }]} onPress={() => setPly(w.plies[0] + 1)}>
                    <Ionicons name="eye-outline" size={14} color={C.text2} />
                    <Text style={[styles.lessonChipText, { color: C.text2 }]}>Показать</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={{ paddingHorizontal: 8, marginTop: 4 }}>
        <View style={styles.evalBar}>
          <View style={{ width: `${whitePct}%`, backgroundColor: '#fff', height: '100%' }} />
          <Text style={[styles.evalText, { color: evalNow >= 0 ? '#333' : '#eee', left: evalNow >= 0 ? 6 : undefined, right: evalNow < 0 ? 6 : undefined }]}>
            {fmtEval(evalNow)}
          </Text>
        </View>
        <Board
          fen={boardFen}
          size={boardSize}
          orientation={userColor}
          lastMove={cur ? { from: cur.uci.slice(0, 2), to: cur.uci.slice(2, 4) } : null}
          marks={marks}
          arrows={arrows}
        />
      </View>

      <View style={styles.explain}>
        {cur ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.labelDot, { backgroundColor: LABEL_COLORS[cur.label] }]}>
                <Text style={styles.labelDotText}>{LABEL_ICON[cur.label]}</Text>
              </View>
              <Text style={styles.explainTitle}>
                {moveNo(cur.ply)} {cur.san} — {LABEL_RU[cur.label]}
              </Text>
            </View>
            {cur.bestSan && cur.bestUci !== cur.uci && cur.label !== 'excellent' && cur.label !== 'good' && (
              <Text style={styles.explainText}>
                Лучше: <Text style={{ color: C.green, fontWeight: '800' }}>{cur.bestSan}</Text>
                {cur.bestPv.length > 1 ? `  (${cur.bestPv.slice(0, 5).join(' ')})` : ''}
              </Text>
            )}
            {cur.tags.map((t) => (TAG_TEXT[t] ? <Text key={t} style={styles.explainText}>• {TAG_TEXT[t]}</Text> : null))}
            {arrows.length > 0 && <Text style={styles.hintSmall}>Зелёная стрелка показывает, как надо было сходить.</Text>}
          </>
        ) : (
          <Text style={styles.explainText}>Начальная позиция. Листай ходы стрелками или жми «Следующая ошибка».</Text>
        )}
      </View>

      <View style={styles.nav}>
        <Pressable style={styles.navBtn} onPress={() => setPly(0)}>
          <Ionicons name="play-skip-back" size={22} color={C.text} />
        </Pressable>
        <Pressable style={styles.navBtn} onPress={() => setPly((p) => Math.max(0, p - 1))}>
          <Ionicons name="chevron-back" size={26} color={C.text} />
        </Pressable>
        <Pressable style={styles.navBtn} onPress={() => setPly((p) => Math.min(a.moves.length, p + 1))}>
          <Ionicons name="chevron-forward" size={26} color={C.text} />
        </Pressable>
        <Pressable style={styles.navBtn} onPress={() => setPly(a.moves.length)}>
          <Ionicons name="play-skip-forward" size={22} color={C.text} />
        </Pressable>
      </View>
      {keyPlies.length > 0 && (
        <Pressable style={styles.mistakeBtn} onPress={nextMistake}>
          <Ionicons name="alert-circle" size={20} color="#fff" />
          <Text style={styles.mistakeBtnText}>Следующая ошибка ({keyPlies.length})</Text>
        </Pressable>
      )}

      <View style={[styles.card, { flexDirection: 'row', flexWrap: 'wrap' }]}>
        {a.moves.map((m) => (
          <Pressable key={m.ply} onPress={() => setPly(m.ply + 1)} style={[styles.mv, ply === m.ply + 1 && { backgroundColor: C.cardHi }]}>
            <Text style={styles.mvNo}>{m.color === 'w' ? `${m.ply / 2 + 1}.` : ''}</Text>
            <Text style={[styles.mvSan, ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(m.label) && { color: LABEL_COLORS[m.label] }]}>{m.san}</Text>
            {m.label === 'best' || ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(m.label) ? (
              <Text style={[styles.mvIcon, { color: LABEL_COLORS[m.label] }]}>{LABEL_ICON[m.label]}</Text>
            ) : null}
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  progressText: { color: C.text, marginTop: 16, fontSize: 16, fontWeight: '700' },
  progressBar: { width: '80%', height: 8, backgroundColor: C.card, borderRadius: 4, marginTop: 12, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: C.green },
  card: { backgroundColor: C.card, margin: 8, borderRadius: 12, padding: 14 },
  h2: { color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 8 },
  accBox: { flex: 1, backgroundColor: C.bgDark, borderRadius: 10, padding: 10, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  accLabel: { color: C.text2, fontSize: 12 },
  accVal: { color: C.text, fontSize: 26, fontWeight: '900' },
  summary: { color: C.text, fontSize: 15, marginTop: 12, lineHeight: 21 },
  counts: { marginTop: 10 },
  countRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  labelDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  labelDotText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  countName: { color: C.text2, marginLeft: 10, flex: 1 },
  countVal: { fontWeight: '800', fontSize: 15 },
  weak: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10, marginTop: 10 },
  weakTitle: { color: C.text, fontWeight: '800', fontSize: 15 },
  weakAdvice: { color: C.text2, fontSize: 13, marginTop: 4, lineHeight: 18 },
  lessonChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.greenDark, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  lessonChipText: { color: C.green, fontSize: 12, fontWeight: '700' },
  evalBar: { height: 18, backgroundColor: '#403D39', borderRadius: 4, overflow: 'hidden', marginBottom: 6, justifyContent: 'center' },
  evalText: { position: 'absolute', fontSize: 11, fontWeight: '800' },
  explain: { backgroundColor: C.card, margin: 8, borderRadius: 12, padding: 12, minHeight: 70 },
  explainTitle: { color: C.text, fontWeight: '800', fontSize: 15, flex: 1 },
  explainText: { color: C.text2, fontSize: 14, marginTop: 6, lineHeight: 19 },
  hintSmall: { color: C.muted, fontSize: 12, marginTop: 6 },
  nav: { flexDirection: 'row', justifyContent: 'space-around', marginHorizontal: 8 },
  navBtn: { backgroundColor: C.card, borderRadius: 10, paddingVertical: 10, flex: 1, marginHorizontal: 3, alignItems: 'center' },
  mistakeBtn: { flexDirection: 'row', gap: 8, backgroundColor: '#B5534A', margin: 8, marginHorizontal: 11, borderRadius: 10, paddingVertical: 12, justifyContent: 'center', alignItems: 'center' },
  mistakeBtnText: { color: '#fff', fontWeight: '800' },
  mv: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 },
  mvNo: { color: C.muted, fontSize: 13, marginRight: 3 },
  mvSan: { color: C.text, fontSize: 14, fontWeight: '600' },
  mvIcon: { fontSize: 11, fontWeight: '900', marginLeft: 2 },
});
