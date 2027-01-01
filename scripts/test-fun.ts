import assert from 'node:assert/strict';
import { HYPE, heatFor, branchPlies, nextRound, recentLimit, squarePos, type Candidate } from '../src/fun.ts';
import { comboPitch } from '../src/sound.ts';
import { COMBO_MARKS } from '../src/session.ts';

const c = (k: string, p: Partial<Candidate> = {}): Candidate => ({ k, due: false, learned: true, level: 2, ...p });
assert.equal(nextRound([c('a'), c('b', { due: true })], [], () => 0)!.k, 'b', 'due first');
assert.equal(nextRound([c('a', { level: 0 }), c('b', { learned: false })], [], () => 0)!.k, 'b', 'then unfinished');
assert.equal(nextRound([c('a', { level: 3 }), c('b', { level: 1 })], [], () => 0)!.k, 'b', 'then weakest');
assert.equal(nextRound([c('a', { due: true }), c('b')], ['a'], () => 0)!.k, 'b', 'never straight back');
assert.equal(nextRound([c('a')], ['a'], () => 0)!.k, 'a', 'one line still plays');
assert.equal(nextRound([], [], () => 0), undefined);
assert.equal(recentLimit(1), 0);
assert.equal(recentLimit(20), 5);
const many = Array.from({ length: 8 }, (_, i) => c(`l${i}`, { learned: false }));
const seen: string[] = [];
for (let i = 0; i < 24; i++) { const n = nextRound(many, seen, () => 0)!; assert.ok(!seen.slice(-5).includes(n.k), 'no repeat within 5'); seen.push(n.k); }

assert.deepEqual(squarePos('a1', 'white'), { x: 6.25, y: 93.75 });
assert.deepEqual(squarePos('a1', 'black'), { x: 93.75, y: 6.25 });
assert.deepEqual(squarePos('h8', 'white'), { x: 93.75, y: 6.25 });
assert.deepEqual([0, 3, 5, 10].map(heatFor), [0, 1, 2, 3]);
for (const m of COMBO_MARKS) assert.ok(HYPE[m], `shout for ${m}`);
assert.ok(comboPitch(5) > comboPitch(1));
assert.equal(comboPitch(13), comboPitch(99));
assert.deepEqual(branchPlies([['e4', 'e5', 'Nf3'], ['e4', 'e5', 'Bc4'], ['e4', 'c5', 'Nf3']]), [2, 2, 1]);
assert.deepEqual(branchPlies([['d4']]), [0]);
console.log('fun ok');
