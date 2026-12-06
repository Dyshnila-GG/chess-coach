import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LESSONS } from '../data/lessons';
import { HABITS, stageFor, STAGES } from '../data/plan';
import { PUZZLES, THEMES } from '../data/puzzles';
import { DEFAULT_PROFILE, loadProfile, Profile } from '../store/storage';
import { C } from '../theme';

export default function PlanScreen() {
  const [p, setP] = useState<Profile>(DEFAULT_PROFILE);
  useFocusEffect(
    useCallback(() => {
      loadProfile().then(setP);
    }, []),
  );
  const cur = stageFor(p.rating);

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
      <View style={styles.hero}>
        <Text style={styles.heroSmall}>Твой этап</Text>
        <Text style={styles.heroTitle}>{cur.title}</Text>
        <Text style={styles.heroSub}>
          Рейтинг {p.rating} · цель этапа — {cur.range[1]}
        </Text>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${Math.min(100, Math.max(3, ((p.rating - cur.range[0]) / (cur.range[1] - cur.range[0])) * 100))}%` }]} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Привычки, которые дают рост</Text>
        {HABITS.map((h, i) => (
          <View key={i} style={styles.habit}>
            <Ionicons name="checkmark-circle" size={18} color={C.green} />
            <Text style={styles.habitText}>{h}</Text>
          </View>
        ))}
      </View>

      {STAGES.map((s) => {
        const active = s.id === cur.id;
        const done = s.lessons.filter((id) => p.lessonsDone.includes(id)).length;
        return (
          <View key={s.id} style={[styles.card, active && { borderColor: C.green, borderWidth: 2 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={styles.h2NoMargin}>
                {s.title} <Text style={styles.muted}>({s.range[0]}–{s.range[1]})</Text>
              </Text>
              {active && <Text style={styles.badge}>Сейчас</Text>}
            </View>
            <Text style={styles.goal}>{s.goal}</Text>
            <Text style={styles.sub}>
              Уроки: {done} из {s.lessons.length}
            </Text>
            {s.lessons.map((id) => {
              const l = LESSONS.find((x) => x.id === id);
              if (!l) return null;
              const ok = p.lessonsDone.includes(id);
              return (
                <Pressable key={id} style={styles.row} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id } })}>
                  <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={ok ? C.green : C.muted} />
                  <Text style={[styles.rowText, ok && { color: C.muted }]}>{l.title}</Text>
                  <Ionicons name="chevron-forward" size={16} color={C.muted} />
                </Pressable>
              );
            })}
            <Text style={[styles.sub, { marginTop: 10 }]}>Задачи</Text>
            {s.puzzles.map((pz) => {
              const solved = PUZZLES.filter((x) => x.theme === pz.theme && p.puzzlesSolved.includes(x.id)).length;
              const target = Math.min(pz.count, PUZZLES.filter((x) => x.theme === pz.theme).length);
              const title = THEMES.find((t) => t.key === pz.theme)?.title || pz.theme;
              return (
                <Pressable key={pz.theme} style={styles.row} onPress={() => router.push({ pathname: '/puzzles', params: { theme: pz.theme } })}>
                  <Ionicons name="extension-puzzle-outline" size={20} color={solved >= target ? C.green : C.muted} />
                  <Text style={styles.rowText}>{title}</Text>
                  <Text style={styles.muted}>
                    {Math.min(solved, target)}/{target}
                  </Text>
                </Pressable>
              );
            })}
            <Text style={[styles.sub, { marginTop: 10 }]}>В партиях следи за этим</Text>
            {s.focus.map((f, i) => (
              <Text key={i} style={styles.focus}>
                • {f}
              </Text>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: C.greenDark, borderRadius: 14, padding: 16, marginBottom: 10 },
  heroSmall: { color: '#E3F0D5', fontSize: 13, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 30, fontWeight: '900' },
  heroSub: { color: '#E3F0D5', fontSize: 14, marginTop: 2 },
  bar: { height: 8, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 4, marginTop: 12, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#fff' },
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: 'transparent' },
  h2: { color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 8 },
  h2NoMargin: { color: C.text, fontSize: 17, fontWeight: '800' },
  muted: { color: C.muted, fontSize: 13, fontWeight: '400' },
  badge: { backgroundColor: C.green, color: '#fff', fontWeight: '800', fontSize: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, overflow: 'hidden' },
  goal: { color: C.text2, fontSize: 14, marginTop: 4, marginBottom: 8 },
  sub: { color: C.text2, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  rowText: { color: C.text, fontSize: 15, flex: 1 },
  focus: { color: C.text2, fontSize: 14, marginTop: 2 },
  habit: { flexDirection: 'row', gap: 8, marginTop: 6 },
  habitText: { color: C.text2, fontSize: 14, flex: 1, lineHeight: 19 },
});
