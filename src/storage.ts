import { MAX_MISTAKE, MIN_MISTAKE, START_MISTAKE, WINDOW } from './bot.ts';
import type { Outcome } from './game.ts';

export interface Save { mistake: number; history: Outcome[] }
const KEY = 'cue-clash-v1';

export function load(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Save;
    if (s.mistake >= MIN_MISTAKE && s.mistake <= MAX_MISTAKE && Array.isArray(s.history)) return s;
  } catch { /* nothing saved, bad data, or storage blocked */ }
  return { mistake: START_MISTAKE, history: [] };
}

export function save(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ mistake: s.mistake, history: s.history.slice(-WINDOW) }));
  } catch { /* private mode: play on without persistence */ }
}
