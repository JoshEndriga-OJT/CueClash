import './style.css';
import { MAX_LEVEL, MIN_LEVEL, adapt, botSkill, chooseMove, clampLevel } from './bot.ts';
import {
  collapse, createBoard, findMatches, isValidMove, receiveBlack, scoreGroups, swap, validMoves,
  type Move, type Outcome, type Side,
} from './game.ts';
import { BoardView } from './boardView.ts';
import { MODES, isOut, roundResult, targets, type Mode } from './modes.ts';
import { load, save } from './storage.ts';

const ROUND_MS = 60_000;
const ROUNDS = 3; // versus modes; solo is a single round
const BAD_SWAP_COOLDOWN = 500;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Fighter {
  side: Side;
  view: BoardView;
  busy: boolean; // each board resolves on its own, so bots never block your swipes
  incoming: number; // black balls waiting for this board to settle
  wait: number; // ms until it may act again
}

const settings = load();
let fighters: Fighter[] = [];
let round = 0;
let results: Outcome[] = [];
let running = false;
let token = 0; // bumps to cancel stale async work
let remaining = ROUND_MS;

const solo = () => settings.mode === 'solo';
const sides = () => fighters.map((f) => f.side);
const thinkTime = () => botSkill(settings.level).delay * (0.8 + Math.random() * 0.4);

function render(): void {
  for (const f of fighters) f.view.render(f.side, solo());
  $('#time').textContent = String(Math.ceil(remaining / 1000));
  $('#time').classList.toggle('low', remaining <= 10_000);
  $('#info').textContent = solo()
    ? `Solo | Best ${settings.best}`
    : `Round ${round + 1} of ${ROUNDS} | Difficulty ${settings.level.toFixed(2)}`;
}

/** Fresh DOM every round, so no animation state can leak from the last one. */
function buildArena(): void {
  const bots = MODES[settings.mode].bots;
  const enemies = $('#enemies');
  $('#player').replaceChildren();
  enemies.replaceChildren();
  enemies.hidden = bots === 0;
  $('#arena').classList.toggle('solo', bots === 0);

  fighters = Array.from({ length: bots + 1 }, (_, i) => {
    const root = document.createElement('section');
    (i ? enemies : $('#player')).append(root);
    const name = i === 0 ? 'You' : bots > 1 ? `Bot ${i}` : 'Bot';
    const view = new BoardView(root, name, i === 0 ? (m) => void trySwap(0, m) : undefined);
    return { side: { board: createBoard(), meter: 0, cleared: 0 }, view, busy: false, incoming: 0, wait: i ? thinkTime() : 0 };
  });
}

/** Drop queued black balls onto a settled board. */
function deliver(f: Fighter): void {
  if (!f.incoming) return;
  f.view.flash(receiveBlack(f.side, f.incoming), 'hit');
  f.incoming = 0;
}

/** Ends the round if somebody is knocked out, out of time, or out of moves. */
function check(): void {
  if (!running) return;
  const stuckAt = fighters.findIndex((f) => !f.busy && !isOut(f.side) && !validMoves(f.side.board).length);
  const over = remaining <= 0 || stuckAt >= 0;
  if (over) fighters.forEach(deliver);
  const result = roundResult(settings.mode, sides(), over);
  if (!result) return;
  const reason = remaining <= 0 ? "Time's up." : stuckAt === 0 ? 'You have no moves left.' : stuckAt > 0 ? 'A bot has no moves left.' : '';
  endRound(result, reason);
}

async function trySwap(who: number, move: Move): Promise<void> {
  const me = fighters[who];
  if (!running || me.busy || isOut(me.side) || (who === 0 && me.wait > 0)) return;

  if (!isValidMove(me.side.board, move)) {
    me.view.flash([move.a, move.b], 'bad');
    if (who === 0) me.wait = BAD_SWAP_COOLDOWN;
    return;
  }

  me.busy = true;
  const mine = token;
  const board = me.side.board;
  swap(board, move);
  let swapped = [move.a, move.b]; // only the first wave can be intentional
  render();

  for (;;) {
    const groups = findMatches(board, swapped);
    if (!groups.length) break;
    const send = scoreGroups(groups);
    const open = targets(settings.mode, who, sides());
    if (send && open.length) {
      const foe = fighters[open[Math.floor(Math.random() * open.length)]];
      foe.incoming += send;
      if (!foe.busy) deliver(foe);
    }

    const cells = new Set(groups.flatMap((g) => g.cells));
    me.side.cleared += cells.size;
    me.view.flash([...cells], 'pop');
    render();
    check();
    if (mine !== token) return;
    await sleep(160);
    if (mine !== token) return;
    me.view.flash(collapse(board, cells), 'drop');
    swapped = [];
    render();
    await sleep(120);
    if (mine !== token) return;
  }

  me.busy = false;
  deliver(me);
  render();
  check();
}

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(now - last, 250); // a hidden tab cannot burn the whole round
  last = now;
  if (!running || document.hidden) return;
  remaining = Math.max(0, remaining - dt);
  fighters.forEach((f, i) => {
    f.wait -= dt;
    if (i === 0 || f.busy || f.wait > 0 || isOut(f.side) || remaining <= 0 || !running) return;
    f.wait = thinkTime();
    const choice = chooseMove(f.side.board, botSkill(settings.level).mistake);
    if (choice) void trySwap(i, choice.move);
  });
  if (!running) return;
  render();
  check();
}, 100);

function dialog(title: string, body: string, button: string, onClick: () => void): void {
  $('#dialog-title').textContent = title;
  $('#dialog-body').textContent = body;
  const btn = $<HTMLButtonElement>('#dialog-button');
  btn.textContent = button;
  btn.onclick = () => {
    $('#overlay').hidden = true;
    onClick();
  };
  $('#overlay').hidden = false;
  btn.focus();
}

function startRound(): void {
  token++;
  remaining = ROUND_MS;
  buildArena();
  running = true;
  render();
  $('#player .grid').focus({ preventScroll: true });
}

function showMenu(): void {
  running = false;
  token++;
  $('#overlay').hidden = true;
  $('#game').hidden = true;
  $('#menu').hidden = false;
}

function endRound(outcome: Outcome, reason: string): void {
  running = false;
  token++;
  const player = fighters[0].side;

  if (solo()) {
    settings.best = Math.max(settings.best, player.cleared);
    save(settings);
    render();
    dialog('Round over', `${reason} You cleared ${player.cleared} balls. Best: ${settings.best}.`, 'Play again', startRound);
    return;
  }

  results.push(outcome);
  settings.history.push(outcome);
  render(); // shows the difficulty that was just played
  if (settings.adaptive) settings.level = adapt(settings.level, settings.history);
  save(settings);

  const taken = fighters.map((f, i) => `${i ? `Bot ${i}` : 'You'} ${f.side.meter}`).join(', ');
  const score = `${reason} Black balls taken: ${taken}.`.trim();
  const title = { win: 'You win the round', loss: 'You lose the round', draw: 'Dead heat' }[outcome];

  if (round < ROUNDS - 1) {
    dialog(title, score, `Start round ${round + 2}`, () => {
      round++;
      startRound();
    });
    return;
  }
  const count = (o: Outcome) => results.filter((r) => r === o).length;
  const [wins, losses] = [count('win'), count('loss')];
  const verdict = wins === losses ? 'The match is tied' : wins > losses ? 'You win the match' : 'You lose the match';
  dialog(title, `${score} ${verdict}, ${wins} to ${losses}.`, 'Back to menu', showMenu);
}

// ---- Menu ----
const slider = $<HTMLInputElement>('#level');
const number = $<HTMLInputElement>('#level-number');
const adaptive = $<HTMLInputElement>('#adaptive');
for (const input of [slider, number]) {
  input.min = String(MIN_LEVEL);
  input.max = String(MAX_LEVEL);
  input.step = '0.01';
}

function syncMenu(): void {
  slider.value = String(settings.level);
  number.value = settings.level.toFixed(2);
  adaptive.checked = settings.adaptive;
  $('#mode-hint').textContent = MODES[settings.mode].hint;
  $('#difficulty').hidden = solo();
  document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach((r) => (r.checked = r.value === settings.mode));
}

$('#modes').innerHTML = Object.entries(MODES)
  .map(([key, m]) => `<label><input type="radio" name="mode" value="${key}"><span>${m.label}</span></label>`)
  .join('');
$('#modes').addEventListener('change', (e) => {
  settings.mode = (e.target as HTMLInputElement).value as Mode;
  syncMenu();
});

const setLevel = (value: string) => {
  const level = Number.parseFloat(value);
  if (Number.isFinite(level)) settings.level = clampLevel(level);
};
slider.addEventListener('input', () => {
  setLevel(slider.value);
  number.value = settings.level.toFixed(2);
});
number.addEventListener('change', () => {
  setLevel(number.value);
  syncMenu();
});
adaptive.addEventListener('change', () => (settings.adaptive = adaptive.checked));

$('#start').addEventListener('click', () => {
  setLevel(number.value);
  save(settings);
  round = 0;
  results = [];
  $('#menu').hidden = true;
  $('#game').hidden = false;
  startRound();
});
$('#quit').addEventListener('click', () => {
  showMenu();
  syncMenu();
});
$('#dialog-button').addEventListener('click', syncMenu);
syncMenu();
