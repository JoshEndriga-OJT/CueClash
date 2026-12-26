import { allSwaps, isValidMove, type Board, type Move, type Outcome, type Rng } from './game.ts';

export const START_MISTAKE = 0.3;
export const MIN_MISTAKE = 0.1;
export const MAX_MISTAKE = 0.5;
export const STEP = 0.05;
export const WINDOW = 3; // how many "recent rounds" are inspected

/**
 * ADAPTIVE AI, run after every round.
 * mistake = probability that the bot wastes a turn on a swap that matches nothing.
 *  - player lost all recent rounds -> mistake goes DOWN (bot gets sharper)
 *  - player won all recent rounds  -> mistake goes UP   (bot gets sloppier)
 *  - mixed or draws                -> unchanged
 * Always clamped to [0.10, 0.50]. Swap the two signs below for rubber-banding
 * (an easier bot for a struggling player).
 */
export function adapt(mistake: number, history: Outcome[]): number {
  const recent = history.slice(-WINDOW);
  if (recent.length < 2) return mistake; // one round is not a streak
  let next = mistake;
  if (recent.every((o) => o === 'loss')) next -= STEP;
  else if (recent.every((o) => o === 'win')) next += STEP;
  return Math.round(Math.min(MAX_MISTAKE, Math.max(MIN_MISTAKE, next)) * 100) / 100;
}

// Difficulty tiers shown to the player. A lower mistake chance means a higher tier.
const TIERS: [minMistake: number, name: string][] = [
  [0.45, 'Beginner'], // 45-50%
  [0.3, 'Easy'], // 30-40% (starting point)
  [0.2, 'Medium'], // 20-25%
  [0.15, 'Hard'],
  [0, 'Expert'], // 10%
];

export function difficulty(mistake: number): { tier: number; name: string } {
  const i = TIERS.findIndex(([min]) => mistake >= min);
  return { tier: i + 1, name: TIERS[i][1] };
}

/** Pick the bot's next swap: a bad one with probability `mistake`, else a random good one. */
export function chooseMove(board: Board, mistake: number, rng: Rng = Math.random): { move: Move; valid: boolean } | null {
  const good: Move[] = [];
  const bad: Move[] = [];
  for (const m of allSwaps()) (isValidMove(board, m) ? good : bad).push(m);
  const valid = good.length > 0 && !(bad.length > 0 && rng() < mistake);
  const pool = valid ? good : bad;
  if (!pool.length) return null;
  return { move: pool[Math.floor(rng() * pool.length)], valid };
}
