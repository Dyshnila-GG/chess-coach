import { Ionicons } from '@expo/vector-icons';
import { Chess, Move } from 'chess.js';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { botDelay, botForElo, botMove, SAY } from '../engine/bot';
import { analyse, EngineResult, newGame } from '../engine/engine';
import { LABEL_ICON } from '../logic/analysis';
import { CoachVerdict, explainMove, findThreat } from '../logic/coach';
import { bumpDaily, DEFAULT_PROFILE, loadProfile, ratingDelta, Profile, saveGame, updateProfile } from '../store/storage';
import { C, LABEL_COLORS } from '../theme';
import { Arrow, Board, BoardMove, PieceImg } from '../ui/Board';
import { BotAvatar } from '../ui/BotAvatar';
import { playMoveSound, playSound } from '../ui/sounds';

type Over = { result: 'win' | 'loss' | 'draw'; reason: string; title: string; sub: string; id: string; ratingDelta: number; rating: number; rated: boolean };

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
  const params = useLocalSearchParams<{ elo: string; color: 'w' | 'b'; assist: string; mode?: string }>();
  const coach = params.mode === 'coach';
  const elo = parseInt(params.elo || '400', 10);
  const userColor = (params.color as 'w' | 'b') || 'w';
  const assist = params.assist !== '0';
  const bot = botForElo(elo);
  const { width } = useWindowDimensions();

  const g = useRef(new Chess());
  const token = useRef(0);
  const assisted = useRef(coach);
  const pre = useRef<Map<string, Promise<EngineResult>>>(new Map());
  const [coachMsg, setCoachMsg] = useState<CoachVerdict | null>(null);
  const [coachInfo, setCoachInfo] = useState<string>(coach ? 'Я буду разбирать каждый твой ход. Ходи!' : '');
  const [coachBusy, setCoachBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [fen, setFen] = useState(g.current.fen());
  const [history, setHistory] = useState<Move[]>([]);
  const [thinking, setThinking] = useState(false);
  const [over, setOver] = useState<Over | null>(null);
  const [hideEnd, setHideEnd] = useState(false);
  const [hint, setHint] = useState<Arrow | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const profileRef = useRef<Profile>(DEFAULT_PROFILE);
  const [speech, setSpeech] = useState(SAY.start(bot));
  const [speechKey, setSpeechKey] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const moveScroll = useRef<ScrollView>(null);

  function say(t: string) {
    setSpeech(t);
    setSpeechKey((k) => k + 1);
  }

  useEffect(() => {
    loadProfile().then((p) => {
      setProfile(p);
      profileRef.current = p;
      newGame();
      if (userColor === 'b') botTurn();
      else coachTurnStart();
    });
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
    setTimeout(() => moveScroll.current?.scrollToEnd({ animated: true }), 60);
  }

  async function finish(result: 'win' | 'loss' | 'draw', reason: string) {
    token.current++;
    setThinking(false);
    const p = await loadProfile();
    const score = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
    const rated = !assisted.current;
    const delta = rated ? ratingDelta(p.rating, elo, score, p.games) : 0;
    const r2 = Math.max(100, p.rating + delta);
    const id = String(Date.now());
    await saveGame({
      id,
      date: Date.now(),
      botName: bot.name,
      botElo: elo,
      userColor,
      result,
      reason,
      moves: g.current.history(),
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
    playSound('end', profileRef.current.sound);
    bumpDaily('games').catch(() => {});
    say(result === 'win' ? SAY.userWins() : result === 'loss' ? SAY.botWins() : SAY.draw());
    const title = result === 'win' ? 'Победа!' : result === 'loss' ? 'Поражение' : 'Ничья';
    setOver({ result, reason, title, sub: REASON_RU[reason] || reason, id, ratingDelta: r2 - p.rating, rating: r2, rated });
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

  function afterMove(m: Move, byBot: boolean) {
    playMoveSound(m, g.current.inCheck(), profileRef.current.sound);
    Haptics.selectionAsync().catch(() => {});
    if (g.current.inCheck()) say(byBot ? SAY.botCheck() : SAY.userCheck());
    else if (m.captured && VAL[m.captured] >= 3) say(byBot ? SAY.botTakes() : SAY.userTakes());
  }

  function preAnalyse(fen: string) {
    if (!pre.current.has(fen)) pre.current.set(fen, analyse({ fen, depth: 12, multipv: 3 }));
    return pre.current.get(fen)!;
  }

  // Начало хода пользователя в режиме тренера: заранее считаем позицию и ищем угрозы.
  async function coachTurnStart() {
    if (!coach || g.current.isGameOver() || g.current.turn() !== userColor) return;
    const fen = g.current.fen();
    preAnalyse(fen);
    try {
      const t = await findThreat(fen);
      if (g.current.fen() === fen && t) setCoachInfo(t);
    } catch {}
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
    const wait = Math.max(0, botDelay(profileRef.current.botSpeed, elo) - (Date.now() - t0));
    await new Promise((r) => setTimeout(r, wait));
    if (my !== token.current || !uci) return;
    let m: Move;
    try {
      m = g.current.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      const legal = g.current.moves({ verbose: true });
      m = g.current.move(legal[Math.floor(Math.random() * legal.length)]);
    }
    setThinking(false);
    sync();
    afterMove(m, true);
    if (!checkEnd()) coachTurnStart();
  }

  async function onUserMove(bm: BoardMove) {
    if (over || thinking || coachBusy || pending) return;
    const fenBefore = g.current.fen();
    const before = coach ? preAnalyse(fenBefore) : null;
    let m: Move;
    try {
      m = g.current.move({ from: bm.from, to: bm.to, promotion: bm.promotion });
    } catch {
      return;
    }
    sync();
    afterMove(m, false);
    if (checkEnd()) return;
    if (!coach || !before) {
      botTurn();
      return;
    }
    setCoachBusy(true);
    setCoachInfo('');
    const fenAfter = g.current.fen();
    try {
      const [b, a] = await Promise.all([before, analyse({ fen: fenAfter, depth: 12, multipv: 1 })]);
      if (g.current.fen() !== fenAfter) return;
      const v = explainMove(fenBefore, m.from + m.to + (m.promotion || ''), b, a, fenAfter);
      setCoachMsg(v);
      if (v.serious) {
        setPending(true);
        if (v.bestUci) setHint({ from: v.bestUci.slice(0, 2), to: v.bestUci.slice(2, 4), color: 'rgba(129,182,76,0.9)' });
      } else {
        botTurn();
      }
    } finally {
      setCoachBusy(false);
    }
  }

  function coachRetry() {
    setPending(false);
    g.current.undo();
    sync();
    setCoachMsg(null);
    setCoachInfo('Попробуй найти ход получше. Проверь: что соперник сможет взять после твоего хода?');
  }

  function coachContinue() {
    setPending(false);
    setHint(null);
    botTurn();
  }

  function undo() {
    if (over || history.length === 0) return;
    setPending(false);
    setCoachMsg(null);
    assisted.current = true;
    token.current++;
    setThinking(false);
    g.current.undo();
    if (g.current.turn() !== userColor && g.current.history().length) g.current.undo();
    sync();
    if (g.current.turn() !== userColor) botTurn();
    else coachTurnStart();
  }

  async function showHint() {
    if (over || thinking || g.current.turn() !== userColor) return;
    assisted.current = true;
    setHintLoading(true);
    try {
      const r = await analyse({ fen: g.current.fen(), depth: 12, multipv: 1 });
      if (r.bestmove) setHint({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4), color: 'rgba(91,155,213,0.9)' });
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

  async function setSpeed(s: Profile['botSpeed']) {
    const p = await updateProfile((x) => ({ ...x, botSpeed: s }));
    setProfile(p);
    profileRef.current = p;
  }
  async function toggleSound() {
    const p = await updateProfile((x) => ({ ...x, sound: !x.sound }));
    setProfile(p);
    profileRef.current = p;
  }

  const legal = useMemo(
    () => (over || thinking || coachBusy || pending || g.current.turn() !== userColor ? [] : g.current.moves({ verbose: true })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fen, over, thinking, coachBusy, pending],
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
  const orientation = flipped ? botC : userColor;

  function Captured({ side }: { side: 'w' | 'b' }) {
    const list = captured[side];
    const adv = side === 'w' ? captured.diff : -captured.diff;
    const victim = side === 'w' ? 'b' : 'w';
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
        {list.map((p, i) => (
          <View key={i} style={{ marginRight: -7 }}>
            <PieceImg code={victim + p} size={18} />
          </View>
        ))}
        {adv > 0 && <Text style={{ color: C.muted, fontSize: 13, marginLeft: 10 }}>+{adv}</Text>}
      </View>
    );
  }

  const pairs: string[] = [];
  for (let i = 0; i < history.length; i += 2) pairs.push(`${i / 2 + 1}. ${history[i].san}${history[i + 1] ? '  ' + history[i + 1].san : ''}`);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bgDark }} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable hitSlop={12} onPress={() => (history.length && !over ? confirmResign() : router.back())}>
          <Ionicons name="arrow-back" size={28} color={C.text2} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <PieceImg code="wn" size={28} />
          <Text style={styles.logo}>Гамбит</Text>
        </View>
        <Pressable hitSlop={12} onPress={() => setSettingsOpen(true)}>
          <Ionicons name="settings-sharp" size={26} color={C.text2} />
        </Pressable>
      </View>

      <ScrollView ref={moveScroll} horizontal style={styles.moves} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: 12 }} showsHorizontalScrollIndicator={false}>
        {pairs.map((p, i) => (
          <Text key={i} style={[styles.moveText, i === pairs.length - 1 && { color: C.text }]}>
            {p}
            {'    '}
          </Text>
        ))}
      </ScrollView>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        {coach ? (
          <View style={styles.botRow}>
            <View style={styles.coachAvatar}>
              <Ionicons name="school" size={36} color="#fff" />
            </View>
            <Animated.View key={(coachMsg?.text || '') + coachInfo} entering={FadeInDown.duration(220)} style={styles.bubbleWrap}>
              <View style={styles.bubbleTail} />
              <View style={styles.bubble}>
                {coachBusy ? (
                  <Text style={styles.bubbleText}>Смотрю твой ход…</Text>
                ) : (
                  <>
                    {coachMsg && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                        <View style={[styles.labelDot, { backgroundColor: LABEL_COLORS[coachMsg.label] }]}>
                          <Text style={styles.labelDotText}>{LABEL_ICON[coachMsg.label]}</Text>
                        </View>
                        <Text style={[styles.coachTitle, { color: LABEL_COLORS[coachMsg.label] }]}>{coachMsg.title}</Text>
                      </View>
                    )}
                    {coachMsg?.text ? <Text style={styles.bubbleSmall}>{coachMsg.text}</Text> : null}
                    {coachInfo ? <Text style={[styles.bubbleSmall, coachMsg ? { marginTop: 4, color: '#8a5a00' } : null]}>{coachInfo}</Text> : null}
                    {pending && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <Pressable style={styles.coachBtn} onPress={coachRetry}>
                          <Text style={styles.coachBtnText}>Вернуть ход</Text>
                        </Pressable>
                        <Pressable style={[styles.coachBtn, { backgroundColor: '#E8E6E3' }]} onPress={coachContinue}>
                          <Text style={[styles.coachBtnText, { color: '#333' }]}>Продолжить</Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                )}
              </View>
            </Animated.View>
          </View>
        ) : (
          <View style={styles.botRow}>
            <BotAvatar piece={bot.piece} color={bot.color} size={64} />
            <Animated.View key={speechKey} entering={FadeInDown.duration(220)} style={styles.bubbleWrap}>
              <View style={styles.bubbleTail} />
              <View style={styles.bubble}>
                <Text style={styles.bubbleText}>{speech}</Text>
              </View>
            </Animated.View>
          </View>
        )}
        <View style={styles.nameRow}>
          <Text style={styles.pName}>
            {bot.name} <Text style={styles.pElo}>({elo})</Text>
          </Text>
          <Captured side={botC} />
          <View style={{ flex: 1 }} />
          {thinking && <ActivityIndicator size="small" color={C.green} />}
        </View>

        <Board
          fen={fen}
          size={width}
          orientation={orientation}
          interactive={!over && !thinking && !coachBusy && !pending}
          legalMoves={legal}
          onMove={onUserMove}
          lastMove={last ? { from: last.from, to: last.to } : null}
          checkSquare={kingSquare(g.current)}
          arrows={hint ? [hint] : []}
        />

        <View style={styles.nameRow}>
          <Text style={styles.pName}>
            Ты <Text style={styles.pElo}>({profile.rating})</Text>
          </Text>
          <Captured side={userColor} />
        </View>
      </View>

      <View style={styles.toolbar}>
        <ToolBtn icon="list" label="Настройки" onPress={() => setSettingsOpen(true)} />
        <ToolBtn icon="flag" label={history.length ? 'Сдаться' : 'Выйти'} onPress={() => (history.length ? confirmResign() : router.back())} />
        {assist && <ToolBtn icon="bulb" label="Подсказка" onPress={showHint} loading={hintLoading} />}
        {assist && <ToolBtn icon="arrow-undo" label="Отменить" onPress={undo} />}
      </View>

      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <Pressable style={styles.modalBg} onPress={() => setSettingsOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Настройки партии</Text>
            <Text style={styles.sheetLabel}>Скорость бота</Text>
            <View style={styles.segment}>
              {(
                [
                  ['fast', 'Быстро'],
                  ['normal', 'Обычно'],
                  ['slow', 'Медленно'],
                ] as const
              ).map(([k, t]) => (
                <Pressable key={k} onPress={() => setSpeed(k)} style={[styles.segBtn, profile.botSpeed === k && styles.segSel]}>
                  <Text style={[styles.segText, profile.botSpeed === k && { color: '#fff' }]}>{t}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.sheetRow} onPress={toggleSound}>
              <Ionicons name={profile.sound ? 'volume-high' : 'volume-mute'} size={22} color={C.text2} />
              <Text style={styles.sheetRowText}>Звук ходов: {profile.sound ? 'вкл' : 'выкл'}</Text>
            </Pressable>
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                setFlipped((f) => !f);
                setSettingsOpen(false);
              }}
            >
              <Ionicons name="swap-vertical" size={22} color={C.text2} />
              <Text style={styles.sheetRowText}>Перевернуть доску</Text>
            </Pressable>
            <Text style={styles.sheetNote}>Подсказка или отмена хода делают партию нерейтинговой.</Text>
          </Pressable>
        </Pressable>
      </Modal>

      {over && hideEnd && (
        <Animated.View entering={FadeIn} style={styles.endBar}>
          <Text style={{ color: C.text, fontWeight: '700', flex: 1 }}>
            {over.title} · {over.sub}
          </Text>
          <Pressable style={styles.endBarBtn} onPress={() => router.replace({ pathname: '/analysis/[id]', params: { id: over.id } })}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Анализ</Text>
          </Pressable>
          <Pressable style={[styles.endBarBtn, { backgroundColor: C.cardHi }]} onPress={() => setHideEnd(false)}>
            <Text style={{ color: '#fff', fontWeight: '800' }}>Итоги</Text>
          </Pressable>
        </Animated.View>
      )}

      {over && !hideEnd && (
        <Animated.View entering={FadeIn.duration(250)} style={styles.overlay}>
          <Animated.View entering={ZoomIn.springify().damping(14)} style={styles.endCard}>
            <View style={[styles.endHead, { backgroundColor: over.result === 'win' ? C.green : over.result === 'loss' ? '#666361' : '#8B8987' }]}>
              <Ionicons name={over.result === 'win' ? 'trophy' : over.result === 'loss' ? 'sad-outline' : 'hand-left-outline'} size={34} color="#fff" />
              <Text style={styles.endTitle}>{over.title}</Text>
              <Text style={styles.endSub}>{over.sub}</Text>
            </View>
            <View style={{ padding: 18, alignItems: 'center', width: '100%' }}>
              {over.rated ? (
                <Text style={styles.endRating}>
                  Рейтинг: {over.rating}{' '}
                  <Text style={{ color: over.ratingDelta > 0 ? C.green : over.ratingDelta < 0 ? C.red : C.muted }}>
                    ({over.ratingDelta > 0 ? '+' : ''}
                    {over.ratingDelta})
                  </Text>
                </Text>
              ) : (
                <Text style={[styles.endRating, { color: C.muted, fontSize: 14 }]}>{coach ? 'Игра с тренером не влияет на рейтинг' : 'Без рейтинга: были подсказки или отмена хода'}</Text>
              )}
              {over.rated && over.ratingDelta === 0 && over.result === 'win' && (
                <Text style={styles.endHint}>Бот слабее тебя на 150+ очков — за победу рейтинг не растёт.</Text>
              )}
              <Pressable style={styles.bigBtn} onPress={() => router.replace({ pathname: '/analysis/[id]', params: { id: over.id } })}>
                <Ionicons name="search" size={20} color="#fff" />
                <Text style={styles.bigBtnText}>Анализ партии</Text>
              </Pressable>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, width: '100%' }}>
                <Pressable
                  style={[styles.smallBtn, { flex: 1 }]}
                  onPress={() => router.replace({ pathname: '/game', params: { elo: String(elo), color: userColor, assist: assist ? '1' : '0', mode: coach ? 'coach' : 'bot' } })}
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
          </Animated.View>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

function ToolBtn({ icon, label, onPress, loading }: { icon: any; label: string; onPress: () => void; loading?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [styles.tool, pressed && { opacity: 0.6 }]} onPress={onPress}>
      {loading ? <ActivityIndicator color={C.text2} /> : <Ionicons name={icon} size={28} color="#A7A6A2" />}
      <Text style={styles.toolText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  logo: { color: C.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  moves: { height: 30, maxHeight: 30, flexGrow: 0 },
  moveText: { color: C.muted, fontSize: 14, fontWeight: '700' },
  botRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, marginBottom: 6 },
  bubbleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 10, marginBottom: 6 },
  bubbleTail: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderRightWidth: 12, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderRightColor: '#fff' },
  bubble: { flex: 1, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  bubbleText: { color: '#262421', fontSize: 16, fontWeight: '600' },
  bubbleSmall: { color: '#262421', fontSize: 14, lineHeight: 19 },
  coachAvatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  coachTitle: { fontSize: 15, fontWeight: '900' },
  labelDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  labelDotText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  coachBtn: { backgroundColor: C.green, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  coachBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  nameRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, minHeight: 34 },
  pName: { color: C.text, fontWeight: '700', fontSize: 15 },
  pElo: { color: C.muted, fontWeight: '400' },
  toolbar: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 10, paddingBottom: 6, backgroundColor: C.bgDark },
  tool: { alignItems: 'center', minWidth: 76, paddingVertical: 4 },
  toolText: { color: '#A7A6A2', fontSize: 13, fontWeight: '700', marginTop: 4 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingBottom: 34 },
  sheetTitle: { color: C.text, fontSize: 19, fontWeight: '800', marginBottom: 14 },
  sheetLabel: { color: C.text2, fontWeight: '700', marginBottom: 8 },
  segment: { flexDirection: 'row', backgroundColor: C.bgDark, borderRadius: 10, padding: 4, marginBottom: 12 },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  segSel: { backgroundColor: C.greenDark },
  segText: { color: C.muted, fontWeight: '700' },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sheetRowText: { color: C.text, fontSize: 16 },
  sheetNote: { color: C.muted, fontSize: 12, marginTop: 8 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  endCard: { width: '100%', backgroundColor: C.card, borderRadius: 16, overflow: 'hidden', alignItems: 'center' },
  endHead: { width: '100%', alignItems: 'center', paddingVertical: 16 },
  endTitle: { color: '#fff', fontSize: 30, fontWeight: '900', marginTop: 4 },
  endSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, marginTop: 2 },
  endRating: { color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  endHint: { color: C.muted, fontSize: 12, textAlign: 'center', marginBottom: 6 },
  bigBtn: { flexDirection: 'row', gap: 8, backgroundColor: C.green, borderRadius: 12, paddingVertical: 14, width: '100%', justifyContent: 'center', alignItems: 'center', borderBottomWidth: 4, borderBottomColor: C.greenDark, marginTop: 10 },
  bigBtnText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  smallBtn: { backgroundColor: C.cardHi, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  smallBtnText: { color: C.text, fontWeight: '700' },
  endBar: { position: 'absolute', left: 12, right: 12, bottom: 90, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 12, padding: 10 },
  endBarBtn: { backgroundColor: C.green, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
});
