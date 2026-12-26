import './style.css';
import { adapt, chooseMove } from './bot.ts';
import {
  METER_MAX, collapse, createBoard, findMatches, isValidMove, judge, receiveBlack,
  scoreGroups, swap, validMoves, type Move, type Outcome, type Side,
} from './game.ts';
import { BoardView } from './boardView.ts';
import { load, save } from './storage.ts';

const ROUND_MS = 60_000;
const ROUNDS = 3;
const BOT_DELAY: [number, number] = [2800, 4200]; // ms of "thinking" per bot turn
const BAD_SWAP_COOLDOWN = 600;
// Mock promo fragments. This is client-side code, so never use real discount codes here.
const FRAGMENTS = ['SAVE', '10%', 'BREAK'];

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const newSide = (): Side => ({ board: createBoard(), meter: 0, stock: 0, cleared: 0 });
let player = newSide();
let bot = newSide();
const saved = load();

let round = 0; // 0..2 within a match
let won: (string | null)[] = [null, null, null];
let running = false;
let locked = false; // the race lock: one swap resolves at a time
let token = 0; // bumps each round so stale async work stops
let remaining = ROUND_MS;
let botWait = 0;
let playerWait = 0;

const views = {
  player: new BoardView($('#player'), 'You', (m) => void trySwap('player', m)),
  bot: new BoardView($('#bot'), 'Bot'),
};

const thinkTime = () => BOT_DELAY[0] + Math.random() * (BOT_DELAY[1] - BOT_DELAY[0]);
const say = (text: string): void => {
  $('#status').textContent = text;
};

function render(): void {
  views.player.render(player);
  views.bot.render(bot);
  $('#time').textContent = String(Math.ceil(remaining / 1000));
  $('#time').classList.toggle('low', remaining <= 10_000);
  $('#round').textContent = `Round ${round + 1} of ${ROUNDS}`;
  $('#skill').textContent = `Bot cushion ${bot.meter}/${METER_MAX} | Bot mistake rate ${Math.round(saved.mistake * 100)}%`;
  $('#code').textContent = won.map((f) => f ?? '????').join(' · ');
}

/** The swap race: the first valid swap takes the lock and resolves. */
async function trySwap(who: 'player' | 'bot', move: Move): Promise<void> {
  if (!running) return;
  const [me, foe] = who === 'player' ? [player, bot] : [bot, player];
  const [myView, foeView] = who === 'player' ? [views.player, views.bot] : [views.bot, views.player];
  if (who === 'player' && (locked || playerWait > 0)) return say('Table is busy, try again.');

  if (!isValidMove(me.board, move)) {
    myView.flash([move.a, move.b], 'bad');
    if (who === 'player') {
      playerWait = BAD_SWAP_COOLDOWN;
      say('No match there.');
    }
    return;
  }

  locked = true;
  const mine = token;
  swap(me.board, move);
  render();
  let swapped = [move.a, move.b]; // only the first wave can be intentional

  for (;;) {
    const groups = findMatches(me.board, swapped);
    if (!groups.length) break;
    const { send, stock } = scoreGroups(groups);
    me.stock += stock;
    if (send) {
      const shield = foe.stock;
      foeView.flash(receiveBlack(foe, send), 'hit');
      const blocked = shield - foe.stock;
      const name = who === 'player' ? 'You send' : 'Bot sends';
      say(`${name} ${send} black ball${send > 1 ? 's' : ''}${blocked ? ` (${blocked} blocked)` : ''}.`);
    } else if (stock) say(`${who === 'player' ? 'You bank' : 'Bot banks'} ${stock} shield.`);

    const cells = new Set(groups.flatMap((g) => g.cells));
    me.cleared += cells.size;
    myView.flash([...cells], 'pop');
    render();
    if (foe.meter >= METER_MAX) break;
    await sleep(160);
    if (mine !== token) return;
    myView.flash(collapse(me.board, cells), 'drop');
    swapped = [];
    render();
    await sleep(120);
    if (mine !== token) return;
  }

  if (!validMoves(me.board).length) {
    me.board = createBoard(); // cushion meter is kept
    say('No moves left, table re-racked.');
  }
  locked = false;
  render();
  if (foe.meter >= METER_MAX) endRound(who === 'player' ? 'win' : 'loss');
  else if (remaining <= 0) endRound(judge(player, bot));
}

function botTurn(): void {
  const choice = chooseMove(bot.board, saved.mistake);
  botWait = thinkTime();
  if (choice) void trySwap('bot', choice.move);
}

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(now - last, 250); // a hidden tab cannot burn the whole round
  last = now;
  if (!running || document.hidden) return;
  remaining = Math.max(0, remaining - dt);
  playerWait -= dt;
  botWait -= dt;
  if (!locked) {
    if (remaining <= 0) return endRound(judge(player, bot));
    if (botWait <= 0) botTurn();
  }
  render();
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
  player = newSide();
  bot = newSide();
  remaining = ROUND_MS;
  botWait = thinkTime();
  playerWait = 0;
  locked = false;
  running = true;
  views.player.select(-1);
  say('Race! Swap neighbouring balls to make 3 in a line.');
  render();
  $('#player .grid').focus({ preventScroll: true });
}

function endRound(outcome: Outcome): void {
  if (!running) return;
  running = false;
  token++;
  saved.history.push(outcome);
  saved.mistake = adapt(saved.mistake, saved.history);
  save(saved);
  if (outcome === 'win') won[round] = FRAGMENTS[round];
  render();

  const score = `Cushions: you ${player.meter}, bot ${bot.meter}. Balls cleared: you ${player.cleared}, bot ${bot.cleared}.`;
  const title = { win: 'You win the round', loss: 'Bot wins the round', draw: 'Dead heat' }[outcome];
  const reward = outcome === 'win' ? ` Promo fragment unlocked: ${FRAGMENTS[round]}` : '';

  if (round < ROUNDS - 1) {
    dialog(title, `${score}${reward}`, `Start round ${round + 2}`, () => {
      round++;
      startRound();
    });
    return;
  }
  // Match over: join whatever fragments were won.
  const got = won.filter(Boolean);
  const final = got.length === ROUNDS
    ? `Your full mock promo code: ${got.join('-')}`
    : got.length
      ? `Partial mock code: ${got.join('-')}. Win all ${ROUNDS} rounds for the full code.`
      : 'No fragments this time.';
  dialog(title, `${score}${reward} ${final}`, 'Play again', () => {
    round = 0;
    won = [null, null, null];
    startRound();
  });
}

render();
dialog(
  'Cue Clash',
  'Match 3+ balls to send black 8-balls to the bot (3 sends 1, 4 sends 2, 5 sends 3). Match 8-balls to bank a shield. A full 16-slot cushion loses; at 60 seconds the emptier cushion wins.',
  'Break!',
  startRound,
);
