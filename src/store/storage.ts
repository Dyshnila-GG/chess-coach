import AsyncStorage from '@react-native-async-storage/async-storage';
import type { GameAnalysis } from '../logic/analysis';

export type GameRecord = {
  id: string;
  date: number;
  botName: string;
  botElo: number;
  userColor: 'w' | 'b';
  result: 'win' | 'loss' | 'draw';
  reason: string;
  moves: string[]; // SAN
  ratingBefore: number;
  ratingAfter: number;
  analysis?: GameAnalysis;
};

export type Profile = {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  lessonsDone: string[];
  puzzlesSolved: string[];
  weakTags: Record<string, number>; // накопленные слабые места по всем партиям
  botSpeed: 'fast' | 'normal' | 'slow';
  sound: boolean;
  daily: { date: string; puzzles: number; games: number; lessons: number };
  streak: number;
  lastActive: string;
};

const K_PROFILE = 'cc.profile.v1';
const K_GAMES = 'cc.games.v1';

export const DEFAULT_PROFILE: Profile = {
  rating: 400,
  games: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  lessonsDone: [],
  puzzlesSolved: [],
  weakTags: {},
  botSpeed: 'normal',
  sound: true,
  daily: { date: '', puzzles: 0, games: 0, lessons: 0 },
  streak: 0,
  lastActive: '',
};

export async function loadProfile(): Promise<Profile> {
  try {
    const s = await AsyncStorage.getItem(K_PROFILE);
    return s ? { ...DEFAULT_PROFILE, ...JSON.parse(s) } : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function saveProfile(p: Profile) {
  await AsyncStorage.setItem(K_PROFILE, JSON.stringify(p));
}

export async function updateProfile(fn: (p: Profile) => Profile): Promise<Profile> {
  const p = fn(await loadProfile());
  await saveProfile(p);
  return p;
}

export async function loadGames(): Promise<GameRecord[]> {
  try {
    const s = await AsyncStorage.getItem(K_GAMES);
    return s ? JSON.parse(s) : [];
  } catch {
    return [];
  }
}

export async function getGame(id: string): Promise<GameRecord | undefined> {
  return (await loadGames()).find((g) => g.id === id);
}

export async function saveGame(g: GameRecord) {
  const all = await loadGames();
  const i = all.findIndex((x) => x.id === g.id);
  if (i >= 0) all[i] = g;
  else all.unshift(g);
  await AsyncStorage.setItem(K_GAMES, JSON.stringify(all.slice(0, 200)));
}

// Изменение рейтинга после партии с ботом.
// Победа над ботом, который слабее на 150+ очков, рейтинг не поднимает.
// Поражение или ничья с таким ботом снимают больше обычного.
export function ratingDelta(rating: number, opp: number, score: number, games: number): number {
  const k = games < 20 ? 40 : 24;
  const exp = 1 / (1 + Math.pow(10, (opp - rating) / 400));
  let d = k * (score - exp);
  const muchWeaker = opp <= rating - 150;
  if (muchWeaker && score === 1) d = 0;
  if (muchWeaker && score < 1) d *= 1.25;
  if (score === 1 && !muchWeaker) d = Math.max(1, d);
  if (score === 0) d = Math.min(-1, d);
  return Math.round(d);
}

export function newRating(rating: number, opp: number, score: number, games: number) {
  return Math.max(100, rating + ratingDelta(rating, opp, score, games));
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterday() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Дневные цели и серия дней подряд.
export async function bumpDaily(kind: 'puzzles' | 'games' | 'lessons') {
  return updateProfile((p) => {
    const t = today();
    const daily = p.daily?.date === t ? { ...p.daily } : { date: t, puzzles: 0, games: 0, lessons: 0 };
    daily[kind] += 1;
    let streak = p.streak || 0;
    if (p.lastActive !== t) streak = p.lastActive === yesterday() ? streak + 1 : 1;
    return { ...p, daily, streak, lastActive: t };
  });
}

export function dailyOf(p: Profile) {
  return p.daily?.date === today() ? p.daily : { date: today(), puzzles: 0, games: 0, lessons: 0 };
}
