import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LESSONS } from '../../data/lessons';
import { WEAKNESS_INFO } from '../../logic/analysis';
import { DEFAULT_PROFILE, GameRecord, loadGames, loadProfile, Profile } from '../../store/storage';
import { C } from '../../theme';

export default function ProfileScreen() {
  const [p, setP] = useState<Profile>(DEFAULT_PROFILE);
  const [games, setGames] = useState<GameRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadProfile().then(setP);
      loadGames().then(setGames);
    }, []),
  );

  const weak = Object.entries(p.weakTags)
    .filter(([k]) => WEAKNESS_INFO[k])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  return (
    <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
      <View style={styles.card}>
        <Text style={styles.muted}>Рейтинг против ботов</Text>
        <Text style={styles.rating}>{p.rating}</Text>
        <View style={styles.stats}>
          <Stat label="Партий" value={p.games} />
          <Stat label="Победы" value={p.wins} color={C.green} />
          <Stat label="Ничьи" value={p.draws} />
          <Stat label="Поражения" value={p.losses} color={C.red} />
        </View>
        <View style={styles.stats}>
          <Stat label="Уроков" value={p.lessonsDone.length} />
          <Stat label="Задач решено" value={p.puzzlesSolved.length} />
        </View>
      </View>

      {weak.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.h2}>Твои частые ошибки</Text>
          {weak.map(([k, n]) => {
            const info = WEAKNESS_INFO[k];
            const lesson = LESSONS.find((l) => l.id === info.lessons[0]);
            return (
              <View key={k} style={styles.weakRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.weakTitle}>{info.title}</Text>
                  <Text style={styles.muted}>Встречалось {n} раз</Text>
                </View>
                {lesson && (
                  <Pressable style={styles.lessonBtn} onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: lesson.id } })}>
                    <Text style={styles.lessonBtnText}>Урок</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>
      )}

      <Text style={[styles.h2, { marginHorizontal: 4, marginTop: 8 }]}>История партий</Text>
      {games.length === 0 && <Text style={[styles.muted, { marginHorizontal: 4 }]}>Сыграй первую партию во вкладке «Играть».</Text>}
      {games.map((g) => (
        <Pressable key={g.id} style={styles.gameRow} onPress={() => router.push({ pathname: '/analysis/[id]', params: { id: g.id } })}>
          <View style={[styles.resultDot, { backgroundColor: g.result === 'win' ? C.green : g.result === 'loss' ? C.red : C.muted }]}>
            <Text style={styles.resultText}>{g.result === 'win' ? '+' : g.result === 'loss' ? '−' : '='}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.gameTitle}>
              {g.botName} ({g.botElo}) · {g.userColor === 'w' ? 'белыми' : 'чёрными'}
            </Text>
            <Text style={styles.muted}>
              {new Date(g.date).toLocaleDateString('ru-RU')} · {Math.ceil(g.moves.length / 2)} ходов
              {g.analysis ? ` · точность ${g.analysis.accuracy[g.userColor]}%` : ''}
            </Text>
          </View>
          <Text style={{ color: g.ratingAfter >= g.ratingBefore ? C.green : C.red, fontWeight: '700', marginRight: 6 }}>
            {g.ratingAfter >= g.ratingBefore ? '+' : ''}
            {g.ratingAfter - g.ratingBefore}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ color: color || C.text, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 10 },
  muted: { color: C.muted, fontSize: 13 },
  rating: { color: C.text, fontSize: 44, fontWeight: '900' },
  stats: { flexDirection: 'row', marginTop: 12 },
  h2: { color: C.text, fontSize: 17, fontWeight: '800', marginBottom: 8 },
  weakRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: 10 },
  weakTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
  lessonBtn: { backgroundColor: C.green, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  lessonBtnText: { color: '#fff', fontWeight: '800' },
  gameRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 10, padding: 12, marginBottom: 8 },
  resultDot: { width: 30, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  resultText: { color: '#fff', fontWeight: '900', fontSize: 18 },
  gameTitle: { color: C.text, fontWeight: '700' },
});
