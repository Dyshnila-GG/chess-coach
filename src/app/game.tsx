import { Ionicons } from '@expo/vector-icons';
import { Chess, Move } from 'chess.js';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { botForElo, botMove } from '../engine/bot';
import { analyse, newGame } from '../engine/engine';
import { loadProfile, newRating, Profile, saveGame, updateProfile } from '../store/storage';
import { C } from '../theme';
import { Arrow, Board, BoardMove, PieceImg } from '../ui/Board';
import { BotAvatar } from '../ui/BotAvatar';

type Over = { result: 'win' | 'loss' | 'draw'; reason: string; title: string; sub: string; id: string; ratingDelta: number; rating: number };

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const REASON_RU: Record<string, string> = {
  checkmate: 'Мат',
  stalemate: 'Пат',
  repetition: 'Троекратное повторение',
  insufficient: 'Недостаточно материала',
  fifty: 'Правило 50 ходов',
  resign: 'Сдача',
};

function kingSquare(g: Chess): string | null {
  if (!g.inCheck()) return null;
  const t = g.turn();
  for (const row of g.board()) for (const p of row) if (p && p.type === 'k' && p.color === t) return p.square;
  return null;
}

export default function GameScreen() {
  const params = useLocalSearchParams<{ elo: string; color: 'w' | 'b'; assist: string }>();
  const elo = parseInt(params.elo || '400', 10);
  const userColor = (params.color as 'w' | 'b') || 'w';
  const assist = params.assist !== '0';
  const bot = botForElo(elo);
  const { width } = useWindowDimensions();

  const g = useRef(new Chess());
  const token = useRef(0);
  const [fen, setFen] = useState(g.current.fen());
  const [history, setHistory] = useState<Move[]>([]);
  const [thinking, setThinking] = useState(false);
  const [over, setOver] = useState<Over | null>(null);
  const [hint, setHint] = useState<Arrow | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hideEnd, setHideEnd] = useState(false);
  const moveScroll = useRef<ScrollView>(null);

  useEffect(() => {
    loadProfile().then(setProfile);
    newGame();
    if (userColor === 'b') botTurn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (over || history.length === 0) return false;
      confirmResign();
      return true;
    });
    return () => sub.remove();
  });

  function sync() {
    setFen(g.current.fen());
    setHistory(g.current.history({ verbose: true }));
    setHint(null);
    setTimeout(() => moveScroll.current?.scrollToEnd({ animated: true }), 50);
  }

  async function finish(result: 'win' | 'loss' | 'draw', reason: string) {
    token.current++;
    setThinking(false);
    const p = await loadProfile();
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    const r2 = newRating(p.rating, elo, score, p.games);
    const id = String(Date.now());
    const moves = g.current.history();
    await saveGame({
      id,
      date: Date.now(),
      botName: bot.name,
      botElo: elo,
      userColor,
      result,
      reason,
      moves,
      ratingBefore: p.rating,
      ratingAfter: r2,
    });
    await updateProfile((x) => ({
      ...x,
      rating: r2,
      games: x.games + 1,
      wins: x.wins + (result === 'win' ? 1 : 0),
      losses: x.losses + (result === 'loss' ? 1 : 0),
      draws: x.draws + (result === 'draw' ? 1 : 0),
    }));
    const title = result === 'win' ? 'Победа!' : result === 'loss' ? 'Поражение' : 'Ничья';
    setOver({ result, reason, title, sub: REASON_RU[reason] || reason, id, ratingDelta: r2 - p.rating, rating: r2 });
    Haptics.notificationAsync(result === 'win' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }

  function checkEnd(): boolean {
    const x = g.current;
    if (!x.isGameOver()) return false;
    if (x.isCheckmate()) finish(x.turn() === userColor ? 'loss' : 'win', 'checkmate');
    else if (x.isStalemate()) finish('draw', 'stalemate');
    else if (x.isThreefoldRepetition()) finish('draw', 'repetition');
    else if (x.isInsufficientMaterial()) finish('draw', 'insufficient');
    else finish('draw', 'fifty');
    return true;
  }

  async function botTurn() {
    const my = ++token.current;
    setThinking(true);
    const t0 = Date.now();
    let uci: string | null = null;
    try {
      uci = await botMove(g.current.fen(), elo);
    } catch (e: any) {
      if (my !== token.current) return;
      setThinking(false);
      Alert.alert('Движок не отвечает', String(e?.message || e));
      return;
    }
    const wait = Math.max(0, 700 + Math.random() * 500 - (Date.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    if (my !== token.current || !uci) return;
    try {
      g.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      const legal = g.current.moves({ verbose: true });
      g.current.move(legal[Math.floor(Math.random() * legal.length)]);
    }
    setThinking(false);
    Haptics.selectionAsync().catch(() => {});
    sync();
    checkEnd();
  }

  function onUserMove(m: BoardMove) {
    if (over || thinking) return;
    try {
      g.current.move({ from: m.from, to: m.to, promotion: m.promotion });
    } catch {
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    sync();
    if (!checkEnd()) botTurn();
  }

  function undo() {
    if (over || history.length === 0) return;
    token.current++;
    setThinking(false);
    g.current.undo();
    if (g.current.turn() !== userColor && g.current.history().length) g.current.undo();
    if (g.current.turn() !== userColor) {
      sync();
      botTurn();
      return;
    }
    sync();
  }

  async function showHint() {
    if (over || thinking || g.current.turn() !== userColor) return;
    setHintLoading(true);
    try {
      const r = await analyse({ fen: g.current.fen(), depth: 12, multipv: 1 });
      if (r.bestmove) setHint({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4), color: 'rgba(91,155,213,0.9)' });
      setHintsUsed((n) => n + 1);
    } finally {
      setHintLoading(false);
    }
  }

  function confirmResign() {
    Alert.alert('Сдаться?', 'Партия засчитается как поражение.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Сдаться', style: 'destructive', onPress: () => finish('loss', 'resign') },
    ]);
  }

  const legal = useMemo(
    () => (over || thinking || g.current.turn() !== userColor ? [] : g.current.moves({ verbose: true })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen, over, thinking],
  );

  const captured = useMemo(() => {
    const byW: string[] = [];
    const byB: string[] = [];
    for (const m of history) if (m.captured) (m.color === 'w' ? byW : byB).push(m.captured);
    const sort = (a: string, b: string) => VAL[a] - VAL[b];
    const mat = (arr: string[]) => arr.reduce((s, p) => s + VAL[p], 0);
    return { w: byW.sort(sort), b: byB.sort(sort), diff: mat(byW) - mat(byB) };
  }, [history]);

  const last = history[history.length - 1];
  const botC: 'w' | 'b' = userColor === 'w' ? 'b' : 'w';

  function CapturedRow({ side }: { side: 'w' | 'b' }) {
    const list = captured[side];
    const adv = side === 'w' ? captured.diff : -captured.diff;
    const victim = side === 'w' ? 'b' : 'w';
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2, minHeight: 16 }}>
        {list.map((p, i) => (
          <View key={i} style={{ marginRight: -6 }}>
            <PieceImg code={victim + p} size={16} />
          </View>
        ))}
        {adv > 0 && <Text style={{ color: C.muted, fontSize: 12, marginLeft: 10 }}>+{adv}</Text>}
      </View>
    );
  }

  const pairs: string[] = [];
  for (let i = 0; i < history.length; i += 2) pairs.push(`${i / 2 + 1}. ${history[i].san}${history[i + 1] ? ' ' + history[i + 1].san : ''}`);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.player}>
        <BotAvatar piece={bot.piece} color={bot.color} size={36} />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Text style={styles.pName}>
            {bot.name} <Text style={styles.pElo}>({elo})</Text>
          </Text>
          <CapturedRow side={botC} />
        </View>
        {thinking && <ActivityIndicator color={C.green} />}
      </View>

      <Board
        fen={fen}
        size={width}
        orientation={userColor}
        interactive={!over && !thinking}
        legalMoves={legal}
        onMove={onUserMove}
        lastMove={last ? { from: last.from, to: last.to } : null}
        checkSquare={kingSquare(g.current)}
        arrows={hint ? [hint] : []}
      />

      <View style={styles.player}>
        <View style={[styles.youAvatar]}>
          <Ionicons name="person" size={22} color="#ddd" />
        </View>
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Text style={styles.pName}>
            Ты <Text style={styles.pElo}>({profile?.rating ?? '…'})</Text>
          </Text>
          <CapturedRow side={userColor} />
        </View>
      </View>

      <ScrollView ref={moveScroll} horizontal style={styles.moves} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 12 }} showsHorizontalScrollIndicator={false}>
        {pairs.length === 0 ? (
          <Text style={styles.moveText}>{userColor === 'w' ? 'Твой ход. Нажми на фигуру, потом на клетку.' : 'Бот ходит первым…'}</Text>
        ) : (
          pairs.map((p, i) => (
            <Text key={i} style={styles.moveText}>
              {p}
              {'   '}
            </Text>
          ))
        )}
      </ScrollView>

      <View style={styles.actions}>
        {assist && (
          <Pressable style={styles.action} onPress={showHint}>
            {hintLoading ? <ActivityIndicator color={C.text2} /> : <Ionicons name="bulb-outline" size={24} color={C.text2} />}
            <Text style={styles.actionText}>Подсказка{hintsUsed ? ` (${hintsUsed})` : ''}</Text>
          </Pressable>
        )}
        {assist && (
          <Pressable style={styles.action} onPress={undo}>
            <Ionicons name="arrow-undo-outline" size={24} color={C.text2} />
            <Text style={styles.actionText}>Назад</Text>
          </Pressable>
        )}
        <Pressable style={styles.action} onPress={() => (history.length ? confirmResign() : router.back())}>
          <Ionicons name={history.length ? 'flag-outline' : 'close'} size={24} color={C.text2} />
          <Text style={styles.actionText}>{history.length ? 'Сдаться' : 'Выйти'}</Text>
        </Pressable>
      </View>

      {over && !hideEnd && (
        <View style={styles.overlay}>
          <View style={styles.endCard}>
            <Text style={[styles.endTitle, { color: over.result === 'win' ? C.green : over.result === 'loss' ? C.red : C.text }]}>{over.title}</Text>
            <Text style={styles.endSub}>{over.sub}</Text>
            <Text style={styles.endRating}>
              Рейтинг: {over.rating}{' '}
              <Text style={{ color: over.ratingDelta >= 0 ? C.green : C.red }}>
                ({over.ratingDelta >= 0 ? '+' : ''}
                {over.ratingDelta})
              </Text>
            </Text>
            <Pressable style={styles.bigBtn} onPress={() => router.replace({ pathname: '/analysis/[id]', params: { id: over.id } })}>
              <Ionicons name="search" size={20} color="#fff" />
              <Text style={styles.bigBtnText}>Анализ партии</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Pressable
                style={[styles.smallBtn, { flex: 1 }]}
                onPress={() => router.replace({ pathname: '/game', params: { elo: String(elo), color: userColor, assist: assist ? '1' : '0' } })}
              >
                <Text style={styles.smallBtnText}>Реванш</Text>
              </Pressable>
              <Pressable style={[styles.smallBtn, { flex: 1 }]} onPress={() => router.back()}>
                <Text style={styles.smallBtnText}>Другой бот</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setHideEnd(true)} style={{ marginTop: 12 }}>
              <Text style={{ color: C.muted }}>Посмотреть доску</Text>
            </Pressable>
          </View>
        </View>
      )}
      {over && hideEnd && (
        <View style={styles.endBar}>
          <Text style={{ color: C.text, fontWeight: '700', flex: 1 }}>{over.title} · {over.sub}</Text>
          <Pressable style={styles.endBarBtn} onPress={() => router.replace({ pathname: '/analysis/[id]', params: { id: over.id } })}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Анализ</Text>
          </Pressable>
          <Pressable style={[styles.endBarBtn, { backgroundColor: C.cardHi }]} onPress={() => setHideEnd(false)}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Итоги</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  player: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.bg },
  youAvatar: { width: 36, height: 36, borderRadius: 8, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  pName: { color: C.text, fontWeight: '700', fontSize: 15 },
  pElo: { color: C.muted, fontWeight: '400' },
  moves: { maxHeight: 40, backgroundColor: C.bgDark, flexGrow: 0 },
  moveText: { color: C.text2, fontSize: 14, fontWeight: '600' },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10, backgroundColor: C.bgDark, marginTop: 'auto' },
  action: { alignItems: 'center', paddingHorizontal: 12, minWidth: 80 },
  actionText: { color: C.text2, fontSize: 12, marginTop: 4 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  endCard: { width: '100%', backgroundColor: C.card, borderRadius: 16, padding: 20, alignItems: 'center' },
  endTitle: { fontSize: 30, fontWeight: '900' },
  endSub: { color: C.text2, fontSize: 15, marginTop: 4 },
  endRating: { color: C.text, fontSize: 16, fontWeight: '700', marginTop: 12, marginBottom: 16 },
  bigBtn: { flexDirection: 'row', gap: 8, backgroundColor: C.green, borderRadius: 12, paddingVertical: 14, width: '100%', justifyContent: 'center', alignItems: 'center', borderBottomWidth: 4, borderBottomColor: C.greenDark },
  bigBtnText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  smallBtn: { backgroundColor: C.cardHi, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  smallBtnText: { color: C.text, fontWeight: '700' },
  endBar: { position: 'absolute', left: 12, right: 12, bottom: 80, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 12, padding: 10 },
  endBarBtn: { backgroundColor: C.green, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
});
