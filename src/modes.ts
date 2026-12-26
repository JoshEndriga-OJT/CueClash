// Who attacks whom, and who wins, for each mode. Index 0 is always the player.
import { judge, type Outcome, type Side } from './game.ts';

export const MODES = {
  solo: { label: 'Solo', hint: 'No enemies. Clear as many balls as you can.', bots: 0 },
  duel: { label: 'PvP', hint: 'You against 1 bot.', bots: 1 },
  ffa: { label: 'PvPvP', hint: 'Free-for-all with 2 bots. Everyone attacks everyone.', bots: 2 },
  gang: { label: 'PvP+P', hint: '2 bots team up and attack only you.', bots: 2 },
} as const;
export type Mode = keyof typeof MODES;

/** Sides an attack may land on. One of them is picked at random. */
export function targets(mode: Mode, attacker: number, count: number): number[] {
  if (mode === 'gang' && attacker !== 0) return [0];
  return Array.from({ length: count }, (_, i) => i).filter((i) => i !== attacker);
}

/**
 * Result for the player, or null while the round goes on. `over` is true when the timer ran
 * out or somebody has no legal swap. You must outscore every bot to win.
 */
export function roundResult(mode: Mode, sides: Side[], over: boolean): Outcome | null {
  if (!over) return null;
  const [player, ...bots] = sides;
  if (mode === 'solo') return 'draw';
  const results = bots.map((b) => judge(player, b));
  return results.includes('loss') ? 'loss' : results.includes('draw') ? 'draw' : 'win';
}
