import Slider from '@react-native-community/slider';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { BOTS, botForElo } from '../../engine/bot';
import { DEFAULT_PROFILE, loadProfile, Profile, ratingDelta } from '../../store/storage';
import { C } from '../../theme';
import { BotAvatar } from '../../ui/BotAvatar';

export default function PlayScreen() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [elo, setElo] = useState(400);
  const [color, setColor] = useState<'w' | 'r' | 'b'>('w');
  const [assist, setAssist] = useState(true);
  const [mode, setMode] = useState<'bot' | 'coach'>('bot');

  useFocusEffect(
    useCallback(() => {
      loadProfile().then(setProfile);
    }, []),
  );

  const bot = botForElo(elo);

  function start() {
    const c = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    router.push({ pathname: '/game', params: { elo: String(elo), color: c, assist: assist ? '1' : '0', mode } });
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
        <View style={[styles.segment, { marginBottom: 14 }]}>
          {(
            [
              ['bot', 'Игра с ботом'],
              ['coach', 'Игра с тренером'],
            ] as const
          ).map(([k, t]) => (
            <Pressable key={k} onPress={() => setMode(k)} style={[styles.segBtn, mode === k && styles.segSel]}>
              <Text style={[styles.segText, mode === k && { color: '#fff' }]}>{t}</Text>
            </Pressable>
          ))}
        </View>
        {mode === 'coach' && (
          <View style={styles.coachNote}>
            <Text style={styles.coachNoteText}>Тренер разбирает каждый твой ход: хвалит хорошие, объясняет ошибки и даёт вернуть ход. Предупреждает об угрозах соперника. Такие партии не влияют на рейтинг.</Text>
          </View>
        )}
        <View style={styles.ratingRow}>
          <Text style={styles.h1}>{mode === 'coach' ? 'Соперник' : 'Игра с ботом'}</Text>
          <View style={styles.ratingPill}>
            <Text style={styles.ratingText}>Твой рейтинг: {profile.rating}</Text>
          </View>
        </View>

        <View style={styles.selected}>
          <BotAvatar piece={bot.piece} color={bot.color} size={64} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.botName}>{bot.name}</Text>
            <Text style={styles.botElo}>{elo} Elo</Text>
            {bot.about ? <Text style={styles.about}>{bot.about}</Text> : null}
          </View>
        </View>

        {mode === 'bot' && <View style={styles.deltaRow}>
          {(
            [
              ['Победа', 1],
              ['Ничья', 0.5],
              ['Поражение', 0],
            ] as const
          ).map(([t, sc]) => {
            const d = ratingDelta(profile.rating, elo, sc, profile.games);
            return (
              <View key={t} style={styles.deltaBox}>
                <Text style={styles.deltaLabel}>{t}</Text>
                <Text style={[styles.deltaVal, { color: d > 0 ? C.green : d < 0 ? C.red : C.muted }]}>
                  {d > 0 ? '+' : ''}
                  {d}
                </Text>
              </View>
            );
          })}
        </View>}

        <Text style={styles.label}>Точный уровень: {elo}</Text>
        <Slider
          minimumValue={100}
          maximumValue={3000}
          step={25}
          value={elo}
          onValueChange={(v) => setElo(Math.round(v))}
          minimumTrackTintColor={C.green}
          maximumTrackTintColor={C.border}
          thumbTintColor={C.green}
        />

        <Text style={[styles.label, { marginTop: 16 }]}>Боты</Text>
        <View style={styles.grid}>
          {BOTS.map((b) => (
            <Pressable key={b.id} onPress={() => setElo(b.elo)} style={[styles.botCard, elo === b.elo && styles.botCardSel]}>
              <BotAvatar piece={b.piece} color={b.color} size={44} />
              <Text style={styles.cardName} numberOfLines={1}>
                {b.name}
              </Text>
              <Text style={styles.cardElo}>{b.elo}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { marginTop: 16 }]}>Играю за</Text>
        <View style={styles.segment}>
          {(
            [
              ['w', 'Белых'],
              ['r', 'Случайно'],
              ['b', 'Чёрных'],
            ] as const
          ).map(([k, t]) => (
            <Pressable key={k} onPress={() => setColor(k)} style={[styles.segBtn, color === k && styles.segSel]}>
              <Text style={[styles.segText, color === k && { color: '#fff' }]}>{t}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'bot' && <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>Помощь</Text>
            <Text style={styles.switchSub}>Подсказки и отмена хода. Если воспользуешься — партия без рейтинга.</Text>
          </View>
          <Switch value={assist} onValueChange={setAssist} trackColor={{ true: C.greenDark, false: C.border }} thumbColor={assist ? C.green : '#ccc'} />
        </View>}
      </ScrollView>

      <View style={styles.bottom}>
        <Pressable style={({ pressed }) => [styles.playBtn, pressed && { opacity: 0.85 }]} onPress={start}>
          <Text style={styles.playText}>Играть</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  h1: { color: C.text, fontSize: 22, fontWeight: '800' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  ratingPill: { backgroundColor: C.card, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  ratingText: { color: C.text2, fontSize: 13, fontWeight: '600' },
  selected: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 12, padding: 14, marginBottom: 16 },
  botName: { color: C.text, fontSize: 20, fontWeight: '800' },
  botElo: { color: C.green, fontSize: 15, fontWeight: '700', marginTop: 2 },
  about: { color: C.text2, fontSize: 13, marginTop: 4 },
  coachNote: { backgroundColor: '#3D4A33', borderRadius: 12, padding: 12, marginBottom: 14 },
  coachNoteText: { color: '#D8E8C8', fontSize: 13, lineHeight: 18 },
  deltaRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  deltaBox: { flex: 1, backgroundColor: C.card, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  deltaLabel: { color: C.muted, fontSize: 12 },
  deltaVal: { fontSize: 17, fontWeight: '800' },
  label: { color: C.text2, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botCard: { width: '23%', backgroundColor: C.card, borderRadius: 10, padding: 8, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  botCardSel: { borderColor: C.green },
  cardName: { color: C.text, fontSize: 11, fontWeight: '700', marginTop: 6 },
  cardElo: { color: C.muted, fontSize: 11 },
  segment: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 10, padding: 4 },
  segBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  segSel: { backgroundColor: C.cardHi },
  segText: { color: C.muted, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 12, padding: 14, marginTop: 16 },
  switchTitle: { color: C.text, fontSize: 15, fontWeight: '700' },
  switchSub: { color: C.muted, fontSize: 12, marginTop: 2 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: C.bg },
  playBtn: { backgroundColor: C.green, borderRadius: 12, paddingVertical: 16, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: C.greenDark },
  playText: { color: '#fff', fontSize: 20, fontWeight: '800' },
});
