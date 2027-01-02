// TV-football telestrator: hand-drawn circles, arrows, X's and a shout over the board. Every mark is worked out from the position.
import { Chess, type Square, type Move } from 'chess.js';

export interface Play { circles: Square[]; arrows: [Square, Square][]; crosses: Square[]; shout: string }
const VALUE: Record<string, number> = { k: 10, q: 9, r: 5, b: 3, n: 3, p: 1 };
const FILES = 'abcdefgh';
const at = (f: number, r: number) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? (FILES[f] + (r + 1)) as Square : undefined);
const ALL = [...FILES].flatMap((_, f) => [0, 1, 2, 3, 4, 5, 6, 7].map(r => at(f, r)!));
const CENTRE: Square[] = ['d4', 'e4', 'd5', 'e5', 'c4', 'c5', 'f4', 'f5'];

/** What to draw for the last move of `sans` (null before the first move). */
export function analyse(sans: string[]): Play | null {
  if (!sans.length) return null;
  const chess = new Chess();
  let m!: Move;
  for (const san of sans) m = chess.move(san);
  const me = m.color, foe = me === 'w' ? 'b' : 'w';
  const hits = (sq: Square) => chess.attackers(sq, me).includes(m.to);
  const targets = ALL.filter(s => chess.get(s)?.color === foe && hits(s)).sort((a, b) => VALUE[chess.get(b)!.type] - VALUE[chess.get(a)!.type]);
  const arrows: [Square, Square][] = [[m.from, m.to], ...targets.slice(0, 2).map(t => [m.to, t] as [Square, Square])];
  // A long-range piece also gets its longest open line: the "deep ball".
  if ('bq'.includes(m.piece) && targets.length < 2) {
    const far = ALL.filter(s => !chess.get(s) && hits(s) && Math.abs(s.charCodeAt(0) - m.to.charCodeAt(0)) === Math.abs(+s[1] - +m.to[1]) && s !== m.from)
      .sort((a, b) => Math.abs(+b[1] - +m.to[1]) - Math.abs(+a[1] - +m.to[1]))[0];
    if (far && Math.abs(+far[1] - +m.to[1]) > 1) arrows.push([m.to, far]);
  }
  // "No entry": empty squares this piece now covers that an enemy pawn could step to.
  const dir = foe === 'w' ? 1 : -1;
  const pawnCanReach = (s: Square) => {
    const f = FILES.indexOf(s[0]), r = +s[1] - 1, one = at(f, r - dir), two = at(f, r - 2 * dir);
    const isPawn = (q?: Square) => !!q && chess.get(q)?.type === 'p' && chess.get(q)?.color === foe;
    return isPawn(one) || (!!one && !chess.get(one) && isPawn(two) && two![1] === (foe === 'w' ? '2' : '7'));
  };
  const crosses = CENTRE.filter(s => !chess.get(s) && hits(s) && pawnCanReach(s)).slice(0, 2);
  if (m.captured) crosses.unshift(m.to);
  const circles: Square[] = [m.to];
  const castle = m.san.startsWith('O-O');
  if (castle) circles.push(((m.san.startsWith('O-O-O') ? 'd' : 'f') + m.to[1]) as Square);
  // The piece keeping watch on the centre, if nothing else is being hit.
  if (!targets.length && arrows.length === 1 && !castle) {
    const c = CENTRE.find(s => hits(s) && !crosses.includes(s));
    if (c) arrows.push([m.to, c]);
  }
  const big = targets.filter(t => chess.get(t)!.type !== 'p');
  const fianchetto = m.piece === 'b' && ['g7', 'b7', 'g2', 'b2'].includes(m.to);
  const shout = m.san.includes('#') ? 'TOUCHDOWN!' : chess.inCheck() ? 'CHECK!'
    : targets.length > 1 && big.length && VALUE[m.piece] < VALUE[chess.get(big[0])!.type] + 1 && m.piece === 'p' ? 'FORK!'
    : m.captured ? (m.piece === 'p' ? 'TACKLE!' : 'SACKED!')
    : castle ? 'SAFE!' : fianchetto ? 'SNIPER!' : sans.length === 1 ? 'KICKOFF!'
    : big.length ? 'PRESSURE!' : targets.length ? 'BLITZ!'
    : m.piece === 'p' ? (CENTRE.includes(m.to) ? 'PUSH!' : 'BLOCK!')
    : m.piece === 'n' ? 'SCRAMBLE!' : 'SET!';
  return { circles, arrows, crosses, shout };
}

const xy = (sq: string, black: boolean): [number, number] => {
  const f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
  return [(black ? 7 - f : f) * 100 + 50, (black ? r : 7 - r) * 100 + 50];
};

/** Draws the marks for `sans` over the board in `wrap`, replacing any earlier ones; an empty list just clears. */
export function telestrate(wrap: Element, sans: string[], orientation: 'white' | 'black') {
  wrap.querySelector('.tele')?.remove();
  const play = analyse(sans);
  if (!play) return;
  const black = orientation === 'black';
  let n = sans.length * 7;
  const j = () => ((n = (n * 73 + 41) % 233) / 233 - .5) * 12; // hand wobble, the same every time
  let order = 0, tip: [number, number] = [400, 400];
  const line = (d: string) => `<path d="${d}" pathLength="1" style="animation-delay:${Math.min(order++ * .04, .4).toFixed(2)}s"/>`;
  const circle = (s: Square) => { const [x, y] = xy(s, black); const k = (v: number) => Math.max(6, Math.min(794, v)).toFixed(0); // edge squares: keep the whole ring on the board
    return line(`M${k(x - 8)} ${k(y - 54)} C${k(x + 62 + j())} ${k(y - 58)} ${k(x + 66)} ${k(y + 52 + j())} ${k(x)} ${k(y + 54)} C${k(x - 64 + j())} ${k(y + 56)} ${k(x - 66)} ${k(y - 48 + j())} ${k(x + 20)} ${k(y - 56)}`); };
  const cross = (s: Square) => { const [x, y] = xy(s, black); return line(`M${x - 36} ${y - 34 + j()}L${x + 34} ${y + 38}`) + line(`M${x + 36} ${y - 38}L${x - 34} ${y + 34 + j()}`); };
  const arrow = ([a, b]: [Square, Square], i: number) => {
    const [x1, y1] = xy(a, black), [x2, y2] = xy(b, black), len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const off = i ? 52 : Math.min(30, len * .12); // the run starts at the square it left
    const sx = x1 + ux * off, sy = y1 + uy * off, ex = x2 - ux * (i ? 40 : 56), ey = y2 - uy * (i ? 40 : 56);
    const bend = (i % 2 ? -1 : 1) * Math.min(46, len * .16);
    const cx = (sx + ex) / 2 - uy * bend, cy = (sy + ey) / 2 + ux * bend;
    const t = Math.atan2(ey - cy, ex - cx), head = (d: number) => `${(ex - 34 * Math.cos(t + d)).toFixed(0)} ${(ey - 34 * Math.sin(t + d)).toFixed(0)}`;
    tip = [ex, ey];
    return line(`M${sx.toFixed(0)} ${sy.toFixed(0)}Q${cx.toFixed(0)} ${cy.toFixed(0)} ${ex.toFixed(0)} ${ey.toFixed(0)}`) + line(`M${head(.55)}L${ex.toFixed(0)} ${ey.toFixed(0)}L${head(-.55)}`);
  };
  const marks = play.circles.map(circle).join('') + play.arrows.map(arrow).join('') + play.crosses.map(cross).join('');
  // The marker pen stays where it finished, as on TV.
  const delay = Math.min(order * .04, .4).toFixed(2), flip = tip[0] > 600 ? -1 : 1, drop = tip[1] > 640 ? -1 : 1;
  const pen = `<g transform="translate(${tip[0].toFixed(0)} ${tip[1].toFixed(0)}) scale(${flip} ${drop}) rotate(28)"><g class="pen" style="animation-delay:${delay}s"><path d="M0 0L22 -11V11Z" fill="#111"/><rect x="22" y="-15" width="36" height="30" fill="#5aa9ff"/><rect x="58" y="-19" width="104" height="38" rx="17" fill="#f4f4f4" stroke="#222" stroke-width="3"/></g></g>`;
  const top = xy(play.circles[0], black)[1] > 400; // shout on the half of the board away from the move
  wrap.insertAdjacentHTML('beforeend', `<svg class="tele" viewBox="0 0 800 800" aria-hidden="true">${marks}${pen}<text x="400" y="${top ? 190 : 650}" transform="rotate(-6 400 ${top ? 190 : 650})" style="animation-delay:.1s">${play.shout}</text></svg>`);
}
