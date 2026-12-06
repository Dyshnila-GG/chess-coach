import type { Move } from 'chess.js';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';

// Звуки ходов. Плееры создаются один раз и переиспользуются.
const SOURCES = {
  move: require('../../assets/sounds/move.wav'),
  capture: require('../../assets/sounds/capture.wav'),
  check: require('../../assets/sounds/check.wav'),
  end: require('../../assets/sounds/end.wav'),
};
type Kind = keyof typeof SOURCES;
const players: Partial<Record<Kind, AudioPlayer>> = {};

export function playSound(kind: Kind, enabled = true) {
  if (!enabled) return;
  try {
    let p = players[kind];
    if (!p) {
      p = createAudioPlayer(SOURCES[kind]);
      players[kind] = p;
    }
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {}
}

export function playMoveSound(m: Move, check: boolean, enabled = true) {
  playSound(check ? 'check' : m.captured ? 'capture' : 'move', enabled);
}
