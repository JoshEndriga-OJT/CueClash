// Attack effects. Each pattern size fires its own projectile (styled in style.css).
export interface Point { x: number; y: number; size: number }

const kind = (balls: number) => (balls <= 3 ? 'cue' : balls === 4 ? 'fire' : balls === 5 ? 'bolt' : 'nova');
const FLIGHT = { cue: 380, fire: 480, bolt: 420, nova: 600 }; // ms

function sprite(className: string, at: Point, size: number): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.style.cssText = `left:${at.x - size / 2}px;top:${at.y - size / 2}px;width:${size}px;height:${size}px`;
  document.querySelector('#fx')!.append(el);
  return el;
}

/** Floating "+300" over a match. */
export function popText(at: Point, text: string): void {
  const el = sprite('points', at, 60);
  el.textContent = text;
  setTimeout(() => el.remove(), 700);
}

/** Fire one projectile; onHit runs at the moment it arrives. */
export function fire(from: Point, to: Point, balls: number, onHit: () => void): void {
  const type = kind(balls);
  const size = from.size * { cue: 0.7, fire: 1, bolt: 1.1, nova: 1.6 }[type];
  const el = sprite(`shot ${type}`, from, size);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const angle = Math.atan2(dy, dx);
  // cue: straight. fire: high arc. bolt: zigzag. nova: slow, swelling lob.
  const frames: Keyframe[] = [0, 0.25, 0.5, 0.75, 1].map((t, i) => {
    const arc = type === 'fire' || type === 'nova' ? -Math.sin(Math.PI * t) * 70 : 0;
    const zig = type === 'bolt' && i % 2 ? (i === 1 ? 22 : -22) : 0;
    const scale = type === 'nova' ? 1 + Math.sin(Math.PI * t) : 1;
    const x = dx * t - Math.sin(angle) * zig;
    const y = dy * t + arc + Math.cos(angle) * zig;
    return { transform: `translate(${x}px, ${y}px) rotate(${angle}rad) scale(${scale})` };
  });
  el.animate(frames, { duration: FLIGHT[type], easing: 'ease-in', fill: 'forwards' });
  setTimeout(() => {
    el.remove();
    const burst = sprite(`burst ${type}`, to, to.size * (type === 'nova' ? 3.2 : type === 'cue' ? 1.8 : 2.4));
    setTimeout(() => burst.remove(), 350);
    onHit();
  }, FLIGHT[type]);
}

export const clearEffects = (): void => document.querySelector('#fx')!.replaceChildren();
