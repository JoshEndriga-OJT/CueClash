import { BLACK, allSwaps, isValidMove, type Board, type Move, type Outcome, type Rng } from './game.ts';

export const MIN_LEVEL = 0.01;
export const MAX_LEVEL = 5;
export const START_LEVEL = 2.5;
export const STEP = 0.25;
export const WINDOW = 3; // how many "recent rounds" are inspected

export const clampLevel = (level: number): number =>
  Math.round(Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, level)) * 100) / 100;

/**
 * Difficulty 0.01 (easiest) to 5.00 (hardest) drives two things:
 *  mistake: chance of wasting a turn on a swap that matches nothing (50% → 10%)
 *  delay:   average milliseconds between bot turns (5000 → 1400)
 */
export function botSkill(level: number): { mistake: number; delay: number } {
  const t = (clampLevel(level) - MIN_LEVEL) / (MAX_LEVEL - MIN_LEVEL);
  return { mistake: 0.5 - 0.4 * t, delay: 5000 - 3600 * t };
}

/**
 * ADAPTIVE AI, run after every round.
 *  - player lost all recent rounds -> level goes UP   (bot gets sharper)
 *  - player won all recent rounds  -> level goes DOWN (bot gets sloppier)
 *  - mixed or draws                -> unchanged
 * Swap the two signs below for rubber-banding (easier bot for a struggling player).
 */
export function adapt(level: number, history: Outcome[]): number {
  const recent = history.slice(-WINDOW);
  if (recent.length < 2) return level; // one round is not a streak
  if (recent.every((o) => o === 'loss')) return clampLevel(level + STEP);
  if (recent.every((o) => o === 'win')) return clampLevel(level - STEP);
  return level;
}

/** Pick the bot's next swap: a bad one with probability `mistake`, else a random good one. */
export function chooseMove(board: Board, mistake: number, rng: Rng = Math.random): { move: Move; valid: boolean } | null {
  const good: Move[] = [];
  const bad: Move[] = [];
  for (const m of allSwaps()) {
    if (board[m.a] === BLACK || board[m.b] === BLACK) continue;
    (isValidMove(board, m) ? good : bad).push(m);
  }
  const valid = good.length > 0 && !(bad.length > 0 && rng() < mistake);
  const pool = valid ? good : bad;
  if (!pool.length) return null;
  return { move: pool[Math.floor(rng() * pool.length)], valid };
}
