import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, CELLS, COLS, collapse, createBoard, findMatches, isValidMove, judge, blackSent, chargeCushion, clearHalfBlack, landBlack, planBlack, points, validMoves, type Side } from '../src/game.ts';
import { roundResult, targets } from '../src/modes.ts';
import { adapt, botSkill, chooseMove } from '../src/bot.ts';

// A background with no matches, so each test controls every line.
const blank = () => Array.from({ length: CELLS }, (_, i) => ((i % COLS) + 2 * Math.floor(i / COLS)) % 4);
const side = (): Side => ({ board: blank(), score: 0, charge: 0 });

test('3/4/5 send 1/2/3; black lines send nothing', () => {
  for (const n of [3, 4, 5]) {
    const b = blank();
    for (let i = 0; i < n; i++) b[i] = 5;
    const [g] = findMatches(b, [0]);
    assert.equal(blackSent(g), n - 2);
    assert.equal(points([g]), n * 100);
  }
  const b = blank();
  b[0] = b[1] = b[2] = BLACK;
  assert.equal(blackSent(findMatches(b, [1])[0]), 0);
});

test('black balls cannot be swapped by hand', () => {
  const b = blank();
  b[0] = b[1] = 5;
  b[2 + COLS] = 5;
  assert.equal(isValidMove(b, { a: 2, b: 2 + COLS }), true);
  b[2] = BLACK;
  assert.equal(isValidMove(b, { a: 2, b: 2 + COLS }), false);
});

test('unintentional matches never score', () => {
  const b = blank();
  b[0] = b[1] = b[2] = 5;
  assert.equal(findMatches(b)[0].intentional, false);
  assert.equal(blackSent(findMatches(b, [100, 101])[0]), 0);
});

test('an L shape is one group of 5', () => {
  const b = blank();
  for (const i of [0, 1, 2, COLS, 2 * COLS]) b[i] = 5;
  const groups = findMatches(b, [0]);
  assert.equal(groups.length, 1);
  assert.equal(blackSent(groups[0]), 3);
});

test('shots have no limit, land where aimed and never make a black line', () => {
  const board = blank();
  const planned = planBlack(board, 30);
  assert.equal(planned.length, 30);
  for (const cell of planned) assert.equal(landBlack(board, cell), cell);
  assert.equal(findMatches(board).length, 0);
  assert.notEqual(landBlack(board, planned[0]), planned[0]); // already black: goes elsewhere
  assert.equal(planBlack(board, 1, new Set(planned)).includes(planned[0]), false);
});

test('new boards are stable and gravity pulls balls down', () => {
  assert.equal(findMatches(createBoard()).length, 0);
  const b = blank();
  b[0] = 5;
  collapse(b, new Set([COLS]));
  assert.equal(b[COLS], 5);
});

test('difficulty spans 0.01-5.00 and adapts', () => {
  assert.ok(botSkill(0.01).mistake > botSkill(5).mistake);
  assert.ok(botSkill(0.01).delay > botSkill(5).delay);
  assert.equal(adapt(2.5, ['loss', 'loss']), 2.75);
  assert.equal(adapt(2.5, ['win', 'win']), 2.25);
  assert.equal(adapt(2.5, ['win', 'loss']), 2.5);
  assert.equal(adapt(5, ['loss', 'loss']), 5);
  assert.equal(adapt(0.01, ['win', 'win']), 0.01);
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

test('modes pick targets and the higher score wins', () => {
  const has = (score: number) => ({ ...side(), score });
  assert.deepEqual(targets('ffa', 1, 3), [0, 2]);
  assert.deepEqual(targets('gang', 1, 3), [0]);
  assert.deepEqual(targets('gang', 0, 3), [1, 2]);
  assert.deepEqual(targets('solo', 0, 1), []);
  assert.equal(roundResult('duel', [has(900), has(300)], false), null);
  assert.equal(roundResult('duel', [has(900), has(300)], true), 'win');
  assert.equal(roundResult('gang', [has(900), has(300), has(1200)], true), 'loss');
  assert.equal(roundResult('ffa', [has(900), has(900), has(300)], true), 'draw');
});

test('cushion fires on every 16th black ball and clears half', () => {
  const s = side();
  const fired = Array.from({ length: 32 }, () => chargeCushion(s));
  assert.deepEqual(fired.flatMap((f, i) => (f ? [i + 1] : [])), [16, 32]);
  for (const cell of planBlack(s.board, 21)) landBlack(s.board, cell);
  assert.equal(clearHalfBlack(s.board).length, 11);
  assert.equal(s.board.filter((c) => c === BLACK).length, 10);
  assert.equal(findMatches(s.board).length, 0);
});
