// Who attacks whom, and who wins, for each mode. Index 0 is always the player.
import { METER_MAX, judge, type Outcome, type Side } from './game.ts';

export const MODES = {
  solo: { label: 'Solo', hint: 'No enemies. Clear as many balls as you can.', bots: 0 },
  duel: { label: 'PvP', hint: 'You against 1 bot.', bots: 1 },
  ffa: { label: 'PvPvP', hint: 'Free-for-all with 2 bots. Everyone attacks everyone.', bots: 2 },
  gang: { label: 'PvP+P', hint: '2 bots team up and attack only you.', bots: 2 },
} as const;
export type Mode = keyof typeof MODES;

export const isOut = (side: Side): boolean => side.meter >= METER_MAX;

/** Sides an attack may land on. One of them is picked at random. */
export function targets(mode: Mode, attacker: number, sides: Side[]): number[] {
  if (mode === 'gang' && attacker !== 0) return isOut(sides[0]) ? [] : [0];
  return sides.map((_, i) => i).filter((i) => i !== attacker && !isOut(sides[i]));
}

/**
 * Result for the player, or null while the round goes on.
 * `over` is true when the timer ran out or somebody has no legal swap.
 */
export function roundResult(mode: Mode, sides: Side[], over: boolean): Outcome | null {
  const [player, ...bots] = sides;
  if (mode === 'solo') return over ? 'draw' : null;
  if (isOut(player)) return 'loss';
  if (bots.every(isOut)) return 'win';
  if (!over) return null;
  if (mode === 'gang') {
    // The bots are one team: compare your hits with theirs combined.
    const theirs = bots.reduce((n, b) => n + b.meter, 0);
    return player.meter === theirs ? 'draw' : player.meter < theirs ? 'win' : 'loss';
  }
  const results = bots.filter((b) => !isOut(b)).map((b) => judge(player, b));
  return results.includes('loss') ? 'loss' : results.includes('draw') ? 'draw' : 'win';
}
