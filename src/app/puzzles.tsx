import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Puzzle, PUZZLES, THEMES } from '../data/puzzles';
import { bumpDaily, loadProfile, updateProfile } from '../store/storage';
import { C } from '../theme';
import { TaskBoard } from '../ui/TaskBoard';

export default function PuzzlesScreen() {
  const params = useLocalSearchParams<{ theme?: string }>();
  const { width } = useWindowDimensions();
  const [theme, setTheme] = useState(params.theme || 'all');
  const [solvedIds, setSolvedIds] = useState<string[]>([]);
  const [cur, setCur] = useState<Puzzle | null>(null);
  const [solved, setSolved] = useState(false);
  const [streak, setStreak] = useState(0);

  const list = useMemo(() => PUZZLES.filter((p) => theme === 'all' || p.theme === theme), [theme]);

  function pick(ids: string[]) {
    const fresh = list.filter((p) => !ids.includes(p.id));
    const pool = fresh.length ? fresh.slice(0, 15) : list;
    setCur(pool.length ? pool[Math.floor(Math.random() * pool.length)] : null);
    setSolved(false);
  }

  useEffect(() => {
    loadProfile().then((p) => {
      setSolvedIds(p.puzzlesSolved);
      pick(p.puzzlesSolved);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  async function onSolved(firstTry: boolean) {
    setSolved(true);
    setStreak((s) => (firstTry ? s + 1 : 0));
    if (!cur) return;
    await bumpDaily('puzzles');
    const p = await updateProfile((x) => ({ ...x, puzzlesSolved: x.puzzlesSolved.includes(cur.id) ? x.puzzlesSolved : [...x.puzzlesSolved, cur.id] }));
    setSolvedIds(p.puzzlesSolved);
  }

  const doneHere = list.filter((p) => solvedIds.includes(p.id)).length;
  const themeTitle = THEMES.find((t) => t.key === theme)?.title || 'Задачи';

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: `Задачи · ${themeTitle}` }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 8, gap: 6 }}>
        {THEMES.map((t) => (
          <Pressable key={t.key} onPress={() => setTheme(t.key)} style={[styles.chip, theme === t.key && styles.chipSel]}>
            <Text style={[styles.chipText, theme === t.key && { color: '#fff' }]}>{t.title}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.info}>
        <Text style={styles.infoText}>
          Решено {doneHere} из {list.length}
        </Text>
        {cur && <Text style={styles.infoText}>Рейтинг ~{cur.rating}</Text>}
        {streak > 1 && <Text style={[styles.infoText, { color: C.yellow }]}>Серия: {streak}</Text>}
      </View>
      {cur ? (
        <>
          <TaskBoard
            key={cur.id}
            fen={cur.fen}
            solution={cur.solution}
            anyMate={cur.theme === 'mate1'}
            lastMove={cur.lastMove}
            size={width}
            onSolved={onSolved}
          />
          <View style={{ paddingHorizontal: 12 }}>
            <Text style={styles.task}>
              {cur.theme.startsWith('mate') ? 'Найди мат.' : 'Найди лучший ход: выигрывай материал.'} Соперник только что сделал ход, подсвеченный жёлтым.
            </Text>
            <Pressable style={[styles.nextBtn, !solved && { backgroundColor: C.cardHi, borderBottomColor: C.card }]} onPress={() => pick(solvedIds)}>
              <Text style={styles.nextText}>{solved ? 'Следующая задача' : 'Пропустить'}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <View style={{ padding: 24 }}>
          <Text style={{ color: C.text2 }}>Задач по этой теме пока нет.</Text>
          <Pressable onPress={() => router.back()}>
            <Text style={{ color: C.green, marginTop: 12 }}>Назад</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  chipSel: { backgroundColor: C.greenDark },
  chipText: { color: C.text2, fontWeight: '700', fontSize: 13 },
  info: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 8 },
  infoText: { color: C.muted, fontSize: 13, fontWeight: '600' },
  task: { color: C.text2, fontSize: 14, marginBottom: 10 },
  nextBtn: { backgroundColor: C.green, borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: C.greenDark },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
