import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, CELLS, COLS, collapse, createBoard, findMatches, isValidMove, judge, receiveBlack, scoreGroups, validMoves, type Side } from '../src/game.ts';
import { roundResult, targets } from '../src/modes.ts';
import { adapt, botSkill, chooseMove } from '../src/bot.ts';

// A background with no matches, so each test controls every line.
const blank = () => Array.from({ length: CELLS }, (_, i) => ((i % COLS) + 2 * Math.floor(i / COLS)) % 4);
const side = (): Side => ({ board: blank(), meter: 0, cleared: 0 });

test('3/4/5 send 1/2/3; black lines send nothing', () => {
  for (const n of [3, 4, 5]) {
    const b = blank();
    for (let i = 0; i < n; i++) b[i] = 5;
    assert.equal(scoreGroups(findMatches(b, [0])), n - 2);
  }
  const b = blank();
  b[0] = b[1] = b[2] = BLACK;
  assert.equal(scoreGroups(findMatches(b, [1])), 0);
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
  assert.equal(scoreGroups(findMatches(b, [100, 101])), 0);
});

test('an L shape is one group of 5', () => {
  const b = blank();
  for (const i of [0, 1, 2, COLS, 2 * COLS]) b[i] = 5;
  const groups = findMatches(b, [0]);
  assert.equal(groups.length, 1);
  assert.equal(scoreGroups(groups), 3);
});

test('hits cap at 16 with no ready-made black lines', () => {
  const s = side();
  assert.equal(receiveBlack(s, 5).length, 5);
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

test('modes pick targets and winners', () => {
  const hit = (meter: number) => ({ ...side(), meter });
  const three = [hit(0), hit(0), hit(0)];
  assert.deepEqual(targets('ffa', 1, three), [0, 2]);
  assert.deepEqual(targets('gang', 1, three), [0]);
  assert.deepEqual(targets('gang', 0, three), [1, 2]);
  assert.deepEqual(targets('solo', 0, [hit(0)]), []);
  assert.equal(roundResult('ffa', [hit(0), hit(16), hit(3)], false), null);
  assert.equal(roundResult('ffa', [hit(0), hit(16), hit(16)], false), 'win');
  assert.equal(roundResult('duel', [hit(16), hit(2)], false), 'loss');
  assert.equal(roundResult('gang', [hit(9), hit(5), hit(5)], true), 'win');
  assert.equal(roundResult('ffa', [hit(9), hit(5), hit(12)], true), 'loss');
});
