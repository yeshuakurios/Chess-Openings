import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { analyse } from '../src/telestrate.ts';
import md from '../content/modern-defence.json' with { type: 'json' };

assert.equal(analyse([]), null);
const fork = analyse('e4 g6 Nc3 Bg7 f4 d6 Nf3 Nf6 Bc4 O-O O-O Nxe4 Nxe4 d5'.split(' '))!;
assert.equal(fork.shout, 'FORK!');
assert.deepEqual(fork.arrows.slice(1).map(a => a[1]).sort(), ['c4', 'e4']);
assert.equal(analyse(['e4', 'g6', 'd4', 'Bg7'])!.shout, 'SNIPER!');
for (const v of md.variations) v.moves.forEach((_, i) => {
  const p = analyse(v.moves.slice(0, i + 1).map(m => m.san))!;
  assert.ok(p.shout && p.circles.length && p.arrows.length, `${v.id} move ${i}`);
  const c = new Chess(); for (const m of v.moves.slice(0, i + 1)) c.move(m.san);
});
console.log('telestrate ok');
