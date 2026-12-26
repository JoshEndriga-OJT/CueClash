// Pure game rules: no DOM, so they can be unit tested.
export const SIZE = 16;
export const BLACK = 6;
export const COLORS = 6; // non-black colours are 0..5
export const METER_MAX = 16;

export type Board = number[]; // row-major, length SIZE * SIZE
export type Rng = () => number;
export interface Move { a: number; b: number }
export interface Group { color: number; cells: number[]; intentional: boolean }
export interface Side { board: Board; meter: number; stock: number; cleared: number }

export const randomColor = (rng: Rng): number => Math.floor(rng() * COLORS);

export function adjacent(a: number, b: number): boolean {
  const dr = Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE));
  const dc = Math.abs((a % SIZE) - (b % SIZE));
  return dr + dc === 1;
}

export function swap(board: Board, { a, b }: Move): void {
  [board[a], board[b]] = [board[b], board[a]];
}

/** True if the ball at i is part of a horizontal or vertical line of 3+. */
export function inRun(board: Board, i: number): boolean {
  const color = board[i];
  const row = Math.floor(i / SIZE);
  const col = i % SIZE;
  const count = (dr: number, dc: number) => {
    let n = 0;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === color) {
      n++; r += dr; c += dc;
    }
    return n;
  };
  return count(0, -1) + count(0, 1) >= 2 || count(-1, 0) + count(1, 0) >= 2;
}

/**
 * Find matches, merging overlapping lines (L and T shapes) into one group.
 *
 * INTENTIONAL FLAG: `swapped` holds the two cells the player or bot just moved.
 * A group is intentional only if it contains one of them. Cascades are searched
 * with no swapped cells, so they are never intentional and never sabotage.
 */
export function findMatches(board: Board, swapped: number[] = []): Group[] {
  const matched = new Set<number>();
  for (let i = 0; i < board.length; i++) if (inRun(board, i)) matched.add(i);

  const groups: Group[] = [];
  const seen = new Set<number>();
  for (const start of matched) {
    if (seen.has(start)) continue;
    const cells = [start];
    seen.add(start);
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k];
      for (const j of [i - 1, i + 1, i - SIZE, i + SIZE]) {
        if (matched.has(j) && !seen.has(j) && adjacent(i, j) && board[j] === board[i]) {
          seen.add(j);
          cells.push(j);
        }
      }
    }
    groups.push({ color: board[start], cells, intentional: cells.some((c) => swapped.includes(c)) });
  }
  return groups;
}

export function isValidMove(board: Board, move: Move): boolean {
  if (!adjacent(move.a, move.b) || board[move.a] === board[move.b]) return false;
  swap(board, move);
  const ok = inRun(board, move.a) || inRun(board, move.b);
  swap(board, move);
  return ok;
}

export function allSwaps(): Move[] {
  const moves: Move[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (i % SIZE < SIZE - 1) moves.push({ a: i, b: i + 1 });
    if (i + SIZE < SIZE * SIZE) moves.push({ a: i, b: i + SIZE });
  }
  return moves;
}

export const validMoves = (board: Board): Move[] => allSwaps().filter((m) => isValidMove(board, m));

/** A board with no ready-made matches and at least one legal move. */
export function createBoard(rng: Rng = Math.random): Board {
  for (;;) {
    const board: Board = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      do board[i] = randomColor(rng);
      while (inRun(board, i));
    }
    if (validMoves(board).length) return board;
  }
}

/** Remove cells, drop what is above them, refill from the top. Returns the changed cells. */
export function collapse(board: Board, remove: Set<number>, rng: Rng = Math.random): number[] {
  const changed: number[] = [];
  for (let c = 0; c < SIZE; c++) {
    let write = SIZE - 1;
    let lowest = -1;
    for (let r = SIZE - 1; r >= 0; r--) {
      const i = r * SIZE + c;
      if (remove.has(i)) lowest = Math.max(lowest, r);
      else board[write-- * SIZE + c] = board[i];
    }
    while (write >= 0) board[write-- * SIZE + c] = randomColor(rng);
    for (let r = 0; r <= lowest; r++) changed.push(r * SIZE + c);
  }
  return changed;
}

/**
 * BLACK-BALL LOGIC (only intentional groups count):
 *  - colour match of n balls: enemyBlack = max(0, n - 2)  (3→1, 4→2, 5→3)
 *  - all-black match of n balls: n go to your stockpile, nothing is sent
 */
export function scoreGroups(groups: Group[]): { send: number; stock: number } {
  let send = 0;
  let stock = 0;
  for (const g of groups) {
    if (!g.intentional) continue;
    if (g.color === BLACK) stock += g.cells.length;
    else send += Math.max(0, g.cells.length - 2);
  }
  return { send, stock };
}

/**
 * Deliver black balls. Stockpiled 8-balls act as a shield and are spent first.
 * Each ball that gets through fills one cushion slot and replaces a random
 * coloured ball, avoiding cells that would create a ready-made black line.
 * Returns the cells that turned black.
 */
export function receiveBlack(side: Side, count: number, rng: Rng = Math.random): number[] {
  const blocked = Math.min(side.stock, count);
  side.stock -= blocked;
  const incoming = Math.min(count - blocked, METER_MAX - side.meter);
  const placed: number[] = [];
  const open = side.board.map((_, i) => i).filter((i) => side.board[i] !== BLACK);
  while (placed.length < incoming && open.length) {
    const i = open.splice(Math.floor(rng() * open.length), 1)[0];
    const old = side.board[i];
    side.board[i] = BLACK;
    if (inRun(side.board, i)) side.board[i] = old;
    else placed.push(i);
  }
  side.meter += incoming;
  return placed;
}

export type Outcome = 'win' | 'loss' | 'draw';

/** Round result from the player's side: emptier cushion wins, then most balls cleared. */
export function judge(player: Side, bot: Side): Outcome {
  if (player.meter !== bot.meter) return player.meter < bot.meter ? 'win' : 'loss';
  if (player.cleared !== bot.cleared) return player.cleared > bot.cleared ? 'win' : 'loss';
  return 'draw';
}
