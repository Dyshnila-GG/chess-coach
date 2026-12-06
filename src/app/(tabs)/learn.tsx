import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LESSONS, SECTIONS } from '../../data/lessons';
import { PUZZLES, THEMES } from '../../data/puzzles';
import { WEAKNESS_INFO } from '../../logic/analysis';
import { dailyOf, DEFAULT_PROFILE, loadProfile, Profile } from '../../store/storage';
import { DAILY_TARGET, stageFor } from '../../data/plan';
import { C } from '../../theme';

export default function LearnScreen() {
  const [p, setP] = useState<Profile>(DEFAULT_PROFILE);

  useFocusEffect(
    useCallback(() => {
      loadProfile().then(setP);
    }, []),
  );

  // Рекомендации: уроки, которые закрывают самые частые ошибки в партиях.
  const recommended: { lessonId: string; reason: string }[] = [];
  Object.entries(p.weakTags)
    .filter(([k]) => WEAKNESS_INFO[k])
    .sort((a, b) => b[1] - a[1])
    .forEach(([k]) => {
      const info = WEAKNESS_INFO[k];
      const l = info.lessons.find((id) => !p.lessonsDone.includes(id) && !recommended.some((r) => r.lessonId === id)) || info.lessons[0];
      if (l && !recommended.some((r) => r.lessonId === l) && recommended.length < 3) recommended.push({ lessonId: l, reason: info.title });
    });
  if (recommended.length === 0) {
    const firstUndone = LESSONS.find((l) => !p.lessonsDone.includes(l.id));
    if (firstUndone) recommended.push({ lessonId: firstUndone.id, reason: 'Следующий урок курса' });
  }

  const total = LESSONS.length;
  const done = LESSONS.filter((l) => p.lessonsDone.includes(l.id)).length;

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={styles.h2NoMargin}>Сегодня</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="flame" size={18} color={p.streak > 0 ? '#FF9A3C' : C.muted} />
            <Text style={{ color: p.streak > 0 ? '#FF9A3C' : C.muted, fontWeight: '800' }}>
              {p.streak} {p.streak % 10 === 1 && p.streak % 100 !== 11 ? 'день' : [2, 3, 4].includes(p.streak % 10) && ![12, 13, 14].includes(p.streak % 100) ? 'дня' : 'дней'}
            </Text>
          </View>
        </View>
        {(
          [
            ['puzzles', 'Задачи', 'extension-puzzle', '/puzzles'],
            ['lessons', 'Урок', 'school', '/plan'],
            ['games', 'Партия', 'game-controller', '/'],
          ] as const
        ).map(([k, t, icon, href]) => {
          const d = dailyOf(p)[k];
          const target = DAILY_TARGET[k];
          const ok = d >= target;
          return (
            <Pressable key={k} style={styles.dailyRow} onPress={() => router.push(href as any)}>
              <Ionicons name={ok ? 'checkmark-circle' : (icon as any)} size={22} color={ok ? C.green : C.text2} />
              <Text style={styles.dailyText}>{t}</Text>
              <View style={styles.dailyBar}>
                <View style={[styles.dailyFill, { width: `${Math.min(100, (d / target) * 100)}%` }]} />
              </View>
              <Text style={styles.dailyNum}>
                {Math.min(d, target)}/{target}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={[styles.card, styles.puzzleCard, { backgroundColor: C.greenDark }]} onPress={() => router.push('/plan')}>
        <Ionicons name="map" size={34} color="#fff" />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.h2NoMargin, { color: '#fff' }]}>План развития</Text>
          <Text style={{ color: '#E3F0D5', fontSize: 13 }}>Этап: {stageFor(p.rating).title} · что учить дальше</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#fff" />
      </Pressable>

      {recommended.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.h2}>Рекомендовано тебе</Text>
          {recommended.map((r) => {
            const l = LESSONS.find((x) => x.id === r.lessonId)!;
            return (
              <Pressable key={r.lessonId} style={styles.recRow} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })}>
                <Ionicons name="flash" size={20} color={C.yellow} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={styles.lessonTitle}>{l.title}</Text>
                  <Text style={styles.muted}>{r.reason}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.muted} />
              </Pressable>
            );
          })}
        </View>
      )}

      <Pressable style={[styles.card, styles.puzzleCard]} onPress={() => router.push('/puzzles')}>
        <Ionicons name="extension-puzzle" size={36} color={C.green} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.h2NoMargin}>Задачи</Text>
          <Text style={styles.muted}>
            Решено {p.puzzlesSolved.length} из {PUZZLES.length}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.muted} />
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 10 }}>
        {THEMES.filter((t) => t.key !== 'all').map((t) => (
          <Pressable key={t.key} style={styles.chip} onPress={() => router.push({ pathname: '/puzzles', params: { theme: t.key } })}>
            <Text style={styles.chipText}>{t.title}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.courseHead}>
        <Text style={styles.h2NoMargin}>Курс</Text>
        <Text style={styles.muted}>
          {done} / {total}
        </Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(done / total) * 100}%` }]} />
      </View>

      {SECTIONS.map((s) => (
        <View key={s} style={{ marginTop: 14 }}>
          <Text style={styles.section}>{s}</Text>
          {LESSONS.filter((l) => l.section === s).map((l) => {
            const isDone = p.lessonsDone.includes(l.id);
            return (
              <Pressable key={l.id} style={styles.lessonRow} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: l.id } })}>
                <View style={[styles.check, isDone && { backgroundColor: C.green, borderColor: C.green }]}>
                  {isDone && <Ionicons name="checkmark" size={16} color="#fff" />}
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.lessonTitle}>{l.title}</Text>
                  <Text style={styles.muted}>{l.about}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.muted} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 10 },
  puzzleCard: { flexDirection: 'row', alignItems: 'center' },
  h2: { color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 6 },
  h2NoMargin: { color: C.text, fontSize: 17, fontWeight: '800' },
  muted: { color: C.muted, fontSize: 13 },
  recRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.border },
  dailyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  dailyText: { color: C.text, fontSize: 15, width: 140 },
  dailyBar: { flex: 1, height: 8, backgroundColor: C.bgDark, borderRadius: 4, overflow: 'hidden' },
  dailyFill: { height: '100%', backgroundColor: C.green },
  dailyNum: { color: C.muted, fontSize: 13, width: 36, textAlign: 'right' },
  chip: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: C.text2, fontWeight: '700', fontSize: 13 },
  courseHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  bar: { height: 8, backgroundColor: C.card, borderRadius: 4, marginTop: 8, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.green },
  section: { color: C.text2, fontSize: 14, fontWeight: '800', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  lessonRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 10, padding: 12, marginBottom: 6 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  lessonTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
});
