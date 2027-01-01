// The game loop: which line comes next, where a square is on screen, and the effects drawn over the board.
// Effects are absolute, pointer-events none: nothing here may move the board (Chessground caches tap positions).

export interface Candidate { k: string; due: boolean; learned: boolean; level: number }

/** How many just-played lines are held back, so the loop never serves the same line twice in a row. */
export const recentLimit = (total: number) => Math.max(0, Math.min(5, total - 1));

/** Endless order: due lines first, then lines never completed, then the weakest; lines just played wait their turn. */
export function nextRound(lines: Candidate[], recent: string[], rnd: () => number = Math.random): Candidate | undefined {
  const held = new Set(recent.slice(-recentLimit(lines.length) || lines.length));
  const open = lines.filter(l => !held.has(l.k));
  const pool = open.length ? open : lines;
  const due = pool.filter(l => l.due);
  if (due.length) return due[0];
  const fresh = pool.filter(l => !l.learned);
  const rest = fresh.length ? fresh : pool;
  const low = Math.min(...rest.map(l => l.level));
  const weakest = rest.filter(l => l.level === low);
  return weakest[Math.min(weakest.length - 1, Math.floor(rnd() * weakest.length))];
}

/** Centre of a square as percentages of the board, from its left and top edges. */
export function squarePos(square: string, orientation: 'white' | 'black'): { x: number; y: number } {
  const file = square.charCodeAt(0) - 97, rank = Number(square[1]) - 1;
  const col = orientation === 'white' ? file : 7 - file, row = orientation === 'white' ? 7 - rank : rank;
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

/** 0 calm, 1 warm (3+ in a row), 2 hot (5+), 3 blazing (10+). */
export const heatFor = (combo: number) => (combo >= 10 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0);
export const HYPE: Record<number, string> = { 5: 'ON FIRE', 10: 'UNSTOPPABLE', 20: 'LEGENDARY', 30: 'UNREAL', 50: 'GODLIKE' };

/** For each line, the first move (0-based ply) that sets it apart from every other line of the opening. */
export function branchPlies(lines: string[][]): number[] {
  return lines.map((a, i) => Math.min(a.length - 1, Math.max(0, ...lines.map((b, j) => {
    if (i === j) return 0;
    let n = 0;
    while (n < a.length && a[n] === b[n]) n++;
    return n;
  }))));
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const wrapEl = () => document.querySelector<HTMLElement>('.board-wrap:has(#board)');
const add = (parent: HTMLElement, cls: string, ms: number) => {
  const el = document.createElement('div');
  el.className = cls; el.setAttribute('aria-hidden', 'true'); parent.appendChild(el);
  setTimeout(() => el.remove(), ms);
  return el;
};

/** Sparks flying out of the square just played. */
export function burst(square: string, orientation: 'white' | 'black', combo: number) {
  const wrap = wrapEl();
  if (!wrap || reduced()) return;
  const { x, y } = squarePos(square, orientation);
  const box = add(wrap, 'burst', 700);
  box.style.left = `${x}%`; box.style.top = `${y}%`;
  const n = 8 + heatFor(combo) * 6;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'), a = (Math.PI * 2 * i) / n, d = 36 + Math.random() * (24 + heatFor(combo) * 16);
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    box.appendChild(s);
  }
}

/** Board glow that grows with the run, and a shout at milestones. A wrong move flashes red. */
export function heat(combo: number, wrong = false, shout = true) {
  const wrap = wrapEl();
  if (!wrap) return;
  wrap.dataset.heat = String(heatFor(combo));
  if (wrong && !reduced()) { wrap.classList.remove('miss'); void wrap.offsetWidth; wrap.classList.add('miss'); }
  if (shout && HYPE[combo] && !reduced()) add(wrap, 'hype', 1100).textContent = HYPE[combo];
}
