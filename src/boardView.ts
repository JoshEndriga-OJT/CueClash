import { BLACK, METER_MAX, SIZE, adjacent, type Move, type Side } from './game.ts';

const NAMES = ['yellow 1', 'blue 2', 'red 3', 'purple 4', 'orange 5', 'green 6', 'black 8'];

/** Renders one 16x16 table plus its cushion meter; optionally accepts input. */
export class BoardView {
  private cells: HTMLElement[] = [];
  private shown: number[] = [];
  private slots: HTMLElement[] = [];
  private grid: HTMLElement;
  private stock: HTMLElement;
  private count: HTMLElement;
  private selected = -1;
  private cursor = 0;

  constructor(root: HTMLElement, title: string, onSwap?: (move: Move) => void) {
    root.innerHTML = `
      <header><h2>${title}</h2><span class="stock"></span></header>
      <div class="rail"><div class="grid" role="grid" aria-label="${title} board"></div></div>
      <div class="meter"></div>
      <p class="count"></p>`;
    this.grid = root.querySelector('.grid')!;
    this.stock = root.querySelector('.stock')!;
    this.count = root.querySelector('.count')!;
    for (let i = 0; i < SIZE * SIZE; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.i = String(i);
      this.cells.push(cell);
      this.grid.append(cell);
    }
    const meter = root.querySelector('.meter')!;
    for (let i = 0; i < METER_MAX; i++) {
      const slot = document.createElement('i');
      this.slots.push(slot);
      meter.append(slot);
    }
    if (onSwap) this.bindInput(onSwap);
  }

  /** Tap two neighbours, swipe a ball, or use arrow keys + Enter. */
  private bindInput(onSwap: (move: Move) => void): void {
    this.grid.classList.add('playable');
    this.grid.tabIndex = 0;
    let down: { i: number; x: number; y: number } | null = null;

    const pick = (i: number) => {
      if (this.selected >= 0 && adjacent(this.selected, i)) {
        const move = { a: this.selected, b: i };
        this.select(-1);
        onSwap(move);
      } else this.select(this.selected === i ? -1 : i);
    };

    this.grid.addEventListener('pointerdown', (e) => {
      const i = (e.target as HTMLElement).dataset.i;
      if (i !== undefined) down = { i: Number(i), x: e.clientX, y: e.clientY };
    });
    this.grid.addEventListener('pointerup', (e) => {
      if (!down) return;
      const { i, x, y } = down;
      down = null;
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < this.cells[i].offsetWidth / 2) return pick(i);
      const j = Math.abs(dx) > Math.abs(dy) ? i + Math.sign(dx) : i + Math.sign(dy) * SIZE;
      if (j >= 0 && j < SIZE * SIZE && adjacent(i, j)) {
        this.select(-1);
        onSwap({ a: i, b: j });
      }
    });
    this.grid.addEventListener('pointercancel', () => (down = null));
    this.grid.addEventListener('keydown', (e) => {
      const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE };
      if (e.key in step) {
        const next = this.cursor + step[e.key];
        if (next >= 0 && next < SIZE * SIZE && adjacent(this.cursor, next)) this.setCursor(next);
      } else if (e.key === 'Enter' || e.key === ' ') pick(this.cursor);
      else return;
      e.preventDefault();
    });
    this.setCursor(0);
  }

  private setCursor(i: number): void {
    this.cells[this.cursor].classList.remove('cursor');
    this.cursor = i;
    this.cells[i].classList.add('cursor');
  }

  select(i: number): void {
    this.cells[this.selected]?.classList.remove('selected');
    this.selected = i;
    this.cells[i]?.classList.add('selected');
  }

  render(side: Side): void {
    side.board.forEach((color, i) => {
      if (this.shown[i] === color) return;
      this.shown[i] = color;
      this.cells[i].dataset.c = String(color);
      this.cells[i].setAttribute('aria-label', NAMES[color]);
      this.cells[i].classList.toggle('eight', color === BLACK);
    });
    this.slots.forEach((s, i) => s.classList.toggle('full', i < side.meter));
    this.stock.textContent = `Shield: ${side.stock}`;
    this.count.textContent = `Cushion ${side.meter}/${METER_MAX}`;
  }

  /** Restart a one-shot CSS animation on some cells. */
  flash(cells: number[], name: 'pop' | 'drop' | 'hit' | 'bad'): void {
    for (const i of cells) this.cells[i].classList.remove('pop', 'drop', 'hit', 'bad');
    void this.grid.offsetWidth;
    for (const i of cells) this.cells[i].classList.add(name);
  }
}
