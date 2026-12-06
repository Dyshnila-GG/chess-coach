import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LESSON_PUZZLE_THEME, LESSONS, LessonStep } from '../../data/lessons';
import { PUZZLES } from '../../data/puzzles';
import { bumpDaily, updateProfile } from '../../store/storage';
import { C } from '../../theme';
import { Board } from '../../ui/Board';
import { PlayBoard, TaskBoard } from '../../ui/TaskBoard';


export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const lesson = LESSONS.find((l) => l.id === id);
  const [i, setI] = useState(0);
  const [solved, setSolved] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);

  // Шаги урока + практика: задачи по теме урока из реальных партий.
  const steps: LessonStep[] = useMemo(() => {
    if (!lesson) return [];
    const extra: LessonStep[] = [];
    if (lesson.practice) {
      const pool = PUZZLES.filter((p) => p.theme === lesson.practice!.theme).slice(0, 12);
      const seed = lesson.id.length;
      for (let k = 0; k < Math.min(lesson.practice.count, pool.length); k++) {
        const p = pool[(seed + k * 5) % pool.length];
        if (extra.some((e) => e.type === 'move' && e.fen === p.fen)) continue;
        extra.push({
          type: 'move',
          text: `Практика ${k + 1}: ${p.theme.startsWith('mate') ? 'найди мат' : 'найди лучший ход'}. Жёлтым подсвечен последний ход соперника.`,
          fen: p.fen,
          solution: p.solution,
          anyMate: p.theme === 'mate1',
          lastMove: p.lastMove,
          success: 'Отлично!',
        });
      }
    }
    return [...lesson.steps, ...extra];
  }, [lesson]);

  if (!lesson)
    return (
      <View style={styles.center}>
        <Text style={{ color: C.text2 }}>Урок не найден</Text>
      </View>
    );

  const step = steps[i];
  const isLast = i === steps.length - 1;
  const canNext = step.type === 'text' || solved[i];
  const theme = LESSON_PUZZLE_THEME[lesson.id];

  async function next() {
    if (!isLast) {
      setI(i + 1);
      return;
    }
    await updateProfile((p) => ({ ...p, lessonsDone: p.lessonsDone.includes(lesson!.id) ? p.lessonsDone : [...p.lessonsDone, lesson!.id] }));
    await bumpDaily('lessons');
    setFinished(true);
  }

  if (finished)
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: lesson.title }} />
        <Ionicons name="trophy" size={72} color={C.yellow} />
        <Text style={styles.doneTitle}>Урок пройден!</Text>
        <Text style={styles.doneSub}>{lesson.title}</Text>
        {theme && (
          <Pressable style={styles.bigBtn} onPress={() => router.replace({ pathname: '/puzzles', params: { theme } })}>
            <Text style={styles.bigBtnText}>Закрепить на задачах</Text>
          </Pressable>
        )}
        <Pressable style={[styles.bigBtn, { backgroundColor: C.cardHi, borderBottomColor: C.card }]} onPress={() => router.back()}>
          <Text style={styles.bigBtnText}>К урокам</Text>
        </Pressable>
      </View>
    );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: lesson.title }} />
      <View style={styles.progress}>
        <View style={[styles.progressFill, { width: `${((i + 1) / steps.length) * 100}%` }]} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.textCard}>
          <Text style={styles.stepNo}>
            Шаг {i + 1} из {steps.length}
          </Text>
          <Text style={styles.text}>{step.text}</Text>
          {step.type !== 'text' && solved[i] && 'success' in step && step.success ? <Text style={styles.success}>{step.success}</Text> : null}
        </View>
        {step.type === 'text' && step.fen && (
          <Board fen={step.fen} size={width} arrows={(step.arrows || []).map((a) => ({ ...a, color: 'rgba(129,182,76,0.85)' }))} hintSquares={step.squares} />
        )}
        {step.type === 'move' && (
          <TaskBoard
            key={i}
            fen={step.fen}
            solution={step.solution}
            accept={step.accept}
            anyMate={step.anyMate}
            lastMove={step.lastMove}
            size={width}
            onSolved={() => setSolved((s) => ({ ...s, [i]: true }))}
          />
        )}
        {step.type === 'play' && (
          <PlayBoard key={i} fen={step.fen} goal={step.goal} maxMoves={step.maxMoves} size={width} onSolved={() => setSolved((s) => ({ ...s, [i]: true }))} />
        )}
      </ScrollView>
      <View style={styles.bottom}>
        <Pressable style={[styles.navBtn, { opacity: i === 0 ? 0.4 : 1 }]} disabled={i === 0} onPress={() => setI(i - 1)}>
          <Ionicons name="chevron-back" size={22} color={C.text} />
        </Pressable>
        <Pressable style={[styles.nextBtn, !canNext && { backgroundColor: C.cardHi, borderBottomColor: C.card }]} disabled={!canNext} onPress={next}>
          <Text style={styles.nextText}>{!canNext ? 'Реши задание' : isLast ? 'Завершить' : 'Далее'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  progress: { height: 6, backgroundColor: C.card },
  progressFill: { height: '100%', backgroundColor: C.green },
  textCard: { backgroundColor: C.card, margin: 10, borderRadius: 12, padding: 14 },
  stepNo: { color: C.muted, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  text: { color: C.text, fontSize: 16, lineHeight: 23 },
  success: { color: C.green, fontSize: 15, fontWeight: '700', marginTop: 8 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, padding: 12, backgroundColor: C.bg },
  navBtn: { backgroundColor: C.card, borderRadius: 12, width: 56, alignItems: 'center', justifyContent: 'center' },
  nextBtn: { flex: 1, backgroundColor: C.green, borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: C.greenDark },
  nextText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  doneTitle: { color: C.text, fontSize: 28, fontWeight: '900', marginTop: 12 },
  doneSub: { color: C.text2, fontSize: 16, marginBottom: 24 },
  bigBtn: { backgroundColor: C.green, borderRadius: 12, paddingVertical: 14, width: '100%', alignItems: 'center', marginTop: 10, borderBottomWidth: 4, borderBottomColor: C.greenDark },
  bigBtnText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
