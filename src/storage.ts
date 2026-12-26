import { START_LEVEL, WINDOW, clampLevel } from './bot.ts';
import type { Outcome } from './game.ts';
import { MODES, type Mode } from './modes.ts';

export interface Save { mode: Mode; level: number; adaptive: boolean; history: Outcome[]; bestScore: number }
const KEY = 'cue-clash-v2';
const fresh = (): Save => ({ mode: 'duel', level: START_LEVEL, adaptive: true, history: [], bestScore: 0 });

export function load(): Save {
  try {
    const s = { ...fresh(), ...(JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Save>) };
    if (s.mode in MODES && Number.isFinite(s.level) && Array.isArray(s.history)) {
      return { ...s, level: clampLevel(s.level) };
    }
  } catch { /* nothing saved, bad data, or storage blocked */ }
  return fresh();
}

export function save(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, history: s.history.slice(-WINDOW) }));
  } catch { /* private mode: play on without persistence */ }
}
