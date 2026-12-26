// Pure game rules: no DOM, so they can be unit tested.
export const COLS = 8;
export const ROWS = 16;
export const CELLS = COLS * ROWS;
export const BLACK = 6;
export const COLORS = 6; // non-black colours are 0..5

export type Board = number[]; // row-major, length CELLS
export type Rng = () => number;
export interface Move { a: number; b: number }
export interface Group { color: number; cells: number[]; intentional: boolean }
export const CUSHION_MAX = 16;
export interface Side { board: Board; score: number; charge: number } // charge = filled cushion slots

export const randomColor = (rng: Rng): number => Math.floor(rng() * COLORS);

export function adjacent(a: number, b: number): boolean {
  const dr = Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));
  const dc = Math.abs((a % COLS) - (b % COLS));
  return dr + dc === 1;
}

export function swap(board: Board, { a, b }: Move): void {
  [board[a], board[b]] = [board[b], board[a]];
}

/** True if the ball at i is part of a horizontal or vertical line of 3+. */
export function inRun(board: Board, i: number): boolean {
  const color = board[i];
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  const count = (dr: number, dc: number) => {
    let n = 0;
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r * COLS + c] === color) {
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
      for (const j of [i - 1, i + 1, i - COLS, i + COLS]) {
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

/** Black balls can never be swapped by hand; only gravity moves them. */
export function isValidMove(board: Board, move: Move): boolean {
  if (!adjacent(move.a, move.b) || board[move.a] === board[move.b]) return false;
  if (board[move.a] === BLACK || board[move.b] === BLACK) return false;
  swap(board, move);
  const ok = inRun(board, move.a) || inRun(board, move.b);
  swap(board, move);
  return ok;
}

export function allSwaps(): Move[] {
  const moves: Move[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (i % COLS < COLS - 1) moves.push({ a: i, b: i + 1 });
    if (i + COLS < CELLS) moves.push({ a: i, b: i + COLS });
  }
  return moves;
}

export const validMoves = (board: Board): Move[] => allSwaps().filter((m) => isValidMove(board, m));

/** A board with no ready-made matches and at least one legal move. */
export function createBoard(rng: Rng = Math.random): Board {
  for (;;) {
    const board: Board = [];
    for (let i = 0; i < CELLS; i++) {
      do board[i] = randomColor(rng);
      while (inRun(board, i));
    }
    if (validMoves(board).length) return board;
  }
}

/** Remove cells, drop what is above them, refill from the top. Returns the changed cells. */
export function collapse(board: Board, remove: Set<number>, rng: Rng = Math.random): number[] {
  const changed: number[] = [];
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    let lowest = -1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const i = r * COLS + c;
      if (remove.has(i)) lowest = Math.max(lowest, r);
      else board[write-- * COLS + c] = board[i];
    }
    while (write >= 0) board[write-- * COLS + c] = randomColor(rng);
    for (let r = 0; r <= lowest; r++) changed.push(r * COLS + c);
  }
  return changed;
}

/** Every cleared pattern is worth 100 points per ball (3 → 300, 4 → 400, ...), cascades included. */
export const points = (groups: Group[]): number => groups.reduce((sum, g) => sum + g.cells.length * 100, 0);

/**
 * BLACK-BALL LOGIC: only intentional colour matches attack.
 * enemyBlack = max(0, n - 2)  (3→1, 4→2, 5→3). Black lines that form by falling just clear.
 */
export const blackSent = (g: Group): number =>
  g.intentional && g.color !== BLACK ? Math.max(0, g.cells.length - 2) : 0;

/** A cell may turn black if it isn't already and doing so makes no ready-made black line. */
function canBlacken(board: Board, i: number): boolean {
  if (board[i] === BLACK) return false;
  const old = board[i];
  board[i] = BLACK;
  const ok = !inRun(board, i);
  board[i] = old;
  return ok;
}

/** Pick random target cells before the shots are fired. `taken` = cells already being shot at. */
export function planBlack(board: Board, count: number, taken = new Set<number>(), rng: Rng = Math.random): number[] {
  const trial = [...board];
  for (const i of taken) trial[i] = BLACK;
  const open = trial.map((_, i) => i);
  const picked: number[] = [];
  while (picked.length < count && open.length) {
    const i = open.splice(Math.floor(rng() * open.length), 1)[0];
    if (!canBlacken(trial, i)) continue;
    trial[i] = BLACK;
    picked.push(i);
  }
  return picked;
}

/**
 * A shot arrives: turn its target black. If the table changed mid-flight and the target
 * no longer works, use a neighbour, then any free cell. Returns the cell used, or -1.
 */
export function landBlack(board: Board, target: number, rng: Rng = Math.random): number {
  const near = [target, target - 1, target + 1, target - COLS, target + COLS]
    .filter((i) => i === target || (i >= 0 && i < CELLS && adjacent(target, i)));
  const at = near.find((i) => canBlacken(board, i)) ?? planBlack(board, 1, new Set(), rng)[0] ?? -1;
  if (at >= 0) board[at] = BLACK;
  return at;
}

/**
 * CUSHION: each black ball received fills one slot. Returns true when the 16th lands,
 * and empties the meter so it can charge again.
 */
export function chargeCushion(side: Side): boolean {
  side.charge = (side.charge + 1) % CUSHION_MAX;
  return side.charge === 0;
}

/**
 * The cushion's effect: half the black balls on the table (rounded up) turn back into
 * coloured balls that make no ready-made line. `skip` = cells busy clearing.
 */
export function clearHalfBlack(board: Board, skip = new Set<number>(), rng: Rng = Math.random): number[] {
  const black = board.map((_, i) => i).filter((i) => board[i] === BLACK && !skip.has(i));
  const cleared: number[] = [];
  const wanted = Math.ceil(black.length / 2);
  while (cleared.length < wanted) {
    const i = black.splice(Math.floor(rng() * black.length), 1)[0];
    const first = randomColor(rng);
    for (let k = 0; k < COLORS; k++) {
      board[i] = (first + k) % COLORS;
      if (!inRun(board, i)) break;
    }
    cleared.push(i);
  }
  return cleared;
}

export type Outcome = 'win' | 'loss' | 'draw';

/** Round result from the player's side: the higher score wins. */
export function judge(player: Side, bot: Side): Outcome {
  if (player.score === bot.score) return 'draw';
  return player.score > bot.score ? 'win' : 'loss';
}
