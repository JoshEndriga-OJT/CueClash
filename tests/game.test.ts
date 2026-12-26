import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, CELLS, COLS, collapse, createBoard, findMatches, isValidMove, judge, receiveBlack, scoreGroups, validMoves, type Side } from '../src/game.ts';
import { adapt, chooseMove, difficulty } from '../src/bot.ts';

// A background with no matches, so each test controls every line.
const blank = () => Array.from({ length: CELLS }, (_, i) => ((i % COLS) + 2 * Math.floor(i / COLS)) % 4);
const side = (): Side => ({ board: blank(), meter: 0, stock: 0, cleared: 0 });

test('3/4/5 send 1/2/3; black banks a shield', () => {
  for (const n of [3, 4, 5]) {
    const b = blank();
    for (let i = 0; i < n; i++) b[i] = 5;
    assert.deepEqual(scoreGroups(findMatches(b, [0])), { send: n - 2, stock: 0 });
  }
  const b = blank();
  b[0] = b[1] = b[2] = BLACK;
  assert.deepEqual(scoreGroups(findMatches(b, [1])), { send: 0, stock: 3 });
});

test('unintentional matches never score', () => {
  const b = blank();
  b[0] = b[1] = b[2] = 5;
  assert.equal(findMatches(b)[0].intentional, false);
  assert.deepEqual(scoreGroups(findMatches(b, [100, 101])), { send: 0, stock: 0 });
});

test('an L shape is one group of 5', () => {
  const b = blank();
  for (const i of [0, 1, 2, COLS, 2 * COLS]) b[i] = 5;
  const groups = findMatches(b, [0]);
  assert.equal(groups.length, 1);
  assert.equal(scoreGroups(groups).send, 3);
});

test('shield blocks first; meter caps at 16; no ready-made black lines', () => {
  const s = side();
  s.stock = 2;
  assert.equal(receiveBlack(s, 5).length, 3);
  assert.equal(s.meter, 3);
  assert.equal(s.stock, 0);
  receiveBlack(s, 99);
  assert.equal(s.meter, 16);
  assert.equal(findMatches(s.board).length, 0);
});

test('new boards are stable and gravity pulls balls down', () => {
  assert.equal(findMatches(createBoard()).length, 0);
  const b = blank();
  b[0] = 5;
  collapse(b, new Set([COLS]));
  assert.equal(b[COLS], 5);
});

test('bot mistake rate adapts and stays within 0.10 to 0.50', () => {
  assert.equal(adapt(0.3, ['loss', 'loss', 'loss']), 0.25);
  assert.equal(adapt(0.3, ['win', 'win', 'win']), 0.35);
  assert.equal(adapt(0.3, ['win', 'loss', 'win']), 0.3);
  assert.equal(adapt(0.3, ['loss']), 0.3);
  assert.equal(adapt(0.1, ['loss', 'loss']), 0.1);
  assert.equal(adapt(0.5, ['win', 'win']), 0.5);
});

test('bot choice validity is honest; ties are judged', () => {
  const b = createBoard();
  for (const mistake of [0, 1]) {
    const c = chooseMove(b, mistake)!;
    assert.equal(c.valid, mistake === 0);
    assert.equal(isValidMove(b, c.move), c.valid);
  }
  assert.equal(judge(side(), side()), 'draw');
});

test('lines do not wrap across rows of the 8-wide table', () => {
  const b = blank();
  b[COLS - 2] = b[COLS - 1] = b[COLS] = 5;
  assert.equal(findMatches(b).length, 0);
});

test('a table with no legal swap is detected', () => {
  assert.equal(validMoves(blank().map(() => BLACK)).length, 0);
});

test('difficulty tiers cover the whole mistake range', () => {
  assert.deepEqual([0.5, 0.3, 0.25, 0.15, 0.1].map((m) => difficulty(m).name), ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert']);
});
