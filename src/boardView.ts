import { BLACK, CELLS, COLS, CUSHION_MAX, adjacent, type Move, type Side } from './game.ts';

const NAMES = ['yellow 1', 'blue 2', 'red 3', 'purple 4', 'orange 5', 'green 6', 'black 8'];

/** Renders one 8x16 table plus its score and cushion meter; optionally accepts input. */
export class BoardView {
  private cells: HTMLElement[] = [];
  private shown: number[] = [];
  private slots: HTMLElement[] = [];
  private grid: HTMLElement;
  private root: HTMLElement;
  private label: HTMLElement;
  private count: HTMLElement;
  private selected = -1;
  private cursor = 0;

  constructor(root: HTMLElement, title: string, onSwap?: (move: Move) => void) {
    root.innerHTML = `
      <h2>${title}</h2>
      <p class="count"></p>
      <div class="rail"><div class="grid" role="grid" aria-label="${title} board"></div></div>
      <div class="meter"></div>
      <p class="charge"></p>`;
    this.root = root;
    this.label = root.querySelector('.charge')!;
    this.grid = root.querySelector('.grid')!;
    this.count = root.querySelector('.count')!;
    for (let i = 0; i < CELLS; i++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.i = String(i);
      this.cells.push(cell);
      this.grid.append(cell);
    }
    const meter = root.querySelector('.meter')!;
    for (let i = 0; i < CUSHION_MAX; i++) {
      const slot = document.createElement('i');
      this.slots.push(slot);
      meter.append(slot);
    }
    if (onSwap) this.bindInput(onSwap);
  }

  /** Tap two neighbours, slide a ball towards another, or use arrow keys + Enter. */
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
      if (i === undefined) return;
      down = { i: Number(i), x: e.clientX, y: e.clientY };
      this.grid.setPointerCapture(e.pointerId);
    });
    // The swap fires as soon as the finger has slid far enough, without waiting for release.
    this.grid.addEventListener('pointermove', (e) => {
      if (!down) return;
      const { i, x, y } = down;
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < this.cells[i].offsetWidth * 0.35) return;
      down = null;
      const j = Math.abs(dx) > Math.abs(dy) ? i + Math.sign(dx) : i + Math.sign(dy) * COLS;
      if (j >= 0 && j < CELLS && adjacent(i, j)) {
        this.select(-1);
        onSwap({ a: i, b: j });
      }
    });
    this.grid.addEventListener('pointerup', () => {
      if (down) pick(down.i); // released without sliding: a tap
      down = null;
    });
    this.grid.addEventListener('pointercancel', () => (down = null));
    this.grid.addEventListener('keydown', (e) => {
      const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS };
      if (e.key in step) {
        const next = this.cursor + step[e.key];
        if (next >= 0 && next < CELLS && adjacent(this.cursor, next)) this.setCursor(next);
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
    this.count.textContent = side.score.toLocaleString('en-US');
    this.slots.forEach((s, i) => s.classList.toggle('full', i < side.charge));
    this.label.textContent = `Cushion ${side.charge}/${CUSHION_MAX}`;
  }

  /** Screen position of the middle of some cells, used to aim shots. */
  centre(cells: number[]): { x: number; y: number; size: number } {
    let x = 0;
    let y = 0;
    let size = 0;
    for (const i of cells) {
      const r = this.cells[i].getBoundingClientRect();
      x += (r.left + r.width / 2) / cells.length;
      y += (r.top + r.height / 2) / cells.length;
      size = this.cells[i].offsetWidth;
    }
    return { x, y, size };
  }

  /** Cushion effect: rails glow, a wave sweeps the table and the cleared cells sparkle. */
  cushion(cells: number[]): void {
    const rail = this.root.querySelector<HTMLElement>('.rail')!;
    rail.querySelector('.wave')?.remove();
    rail.classList.remove('cushion-on');
    void rail.offsetWidth;
    rail.classList.add('cushion-on');
    const wave = document.createElement('div');
    wave.className = 'wave';
    wave.innerHTML = '<b>CUSHION!</b>';
    rail.append(wave);
    setTimeout(() => {
      wave.remove();
      rail.classList.remove('cushion-on');
    }, 900);
    this.flash(cells, 'saved');
  }

  /** Restart a one-shot CSS animation on some cells. */
  flash(cells: number[], name: 'pop' | 'drop' | 'hit' | 'bad' | 'saved'): void {
    for (const i of cells) this.cells[i].classList.remove('pop', 'drop', 'hit', 'bad', 'saved');
    void this.grid.offsetWidth;
    for (const i of cells) this.cells[i].classList.add(name);
  }
}
