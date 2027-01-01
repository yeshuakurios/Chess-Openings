import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { openings, findOpening, findVariation, key } from './content.ts';
import { addNotes, noteCount, loadNotes, startNoteCycle } from './notestore.ts';
import { getFixes, reviewFix, addQuestion, awardLineBonus, clearFlags, dueKeys, exportProgress, getProgress, grantBadges, hasToken, importProgress, isLearned, isShelved, loadProgress, logAttempt, markLearned, review, startCard, setBestCombo, setGames, setShelved, setToken, syncNow, type SyncStatus } from './store.ts';
import { moveLabel, playLine, walkLine, type Ui } from './play.ts';
import { fenAfter, staticBoard } from './board.ts';
import { lineViewerSlot, mountLineViewer } from './lineview.ts';
import { LEVELS, SLOW_MS, hadSpotCheckToday, lineMastery, pickSpotCheck } from './mastery.ts';
import { FIX_DAYS, dueFixes, fixCounts, fixId, whenText, isOpen } from './fixes.ts';
import { Rating } from 'ts-fsrs';
import { troubleSpots } from './mistakes.ts';
import { analyzeGames, gameAttempts, gameMistakeText, gradeOf, mergeImports, IMPORT_VERSION, type GameImport, type GameMistake } from './games.ts';
import { fmtEval } from './grade.ts';
import { explainMistake } from './mistakestory.ts';
import { mountMistakeStory } from './mistakeview.ts';
import { openPlan } from './planview.ts';
import { fetchGames, FIRST_GAMES, LATER_GAMES, USERNAME } from './lichess.ts';
import { aiExplain } from './ai.ts';
import { lineReach, reachText } from './stats.ts';
import { DAILY_GOAL, dayKey, earnedNow, levelFor, streaks, totalXp, xpForAttempt } from './gamify.ts';
import { hasMilestone, isComboMark, newTally, snapshot, summarize, tallyMove, type Snapshot, type Summary, type Tally } from './session.ts';
import { HAPTIC, buzz, confetti, floatXp, glowBoard, masteryCelebration, showCombo, toast } from './juice.ts';
import { esc, screenShell } from './ui.ts';
import { play, soundButton } from './sound.ts';
import { branchPlies, burst, heat, nextRound } from './fun.ts';
import { goTo, installNavLinks, trackEntry } from './nav.ts';
import { answers } from './answers.ts';
import type { Opening, PlanBoard, Variation } from './types.ts';

const GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const DEFAULT_CC_USER = 'bibleoverthinker'; // the owner's Lichess name, prefilled in Settings
const DRILL_CAP = 5; // lines per Drill session; a short, relaxed sitting. The rest stay due for next time
/** Tell the user a new version is ready instead of reloading under them; applying it is their tap. */
const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    // The browser only checks for a new service worker on navigation; a PWA opened from the
    // home screen can sit on the same page for days. Poll, and check again whenever it comes
    // back to the foreground, so "a new version is ready" actually shows up after every deploy.
    if (!registration) return;
    setInterval(() => void registration.update(), 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void registration.update(); });
  },
  onNeedRefresh() {
    const bar = document.createElement('div');
    bar.className = 'update'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>A new version is ready.</span><button class="btn primary" type="button">Reload</button>';
    bar.querySelector('button')!.onclick = () => void updateSW(true);
    document.body.append(bar);
  }
});
const app = document.getElementById('app')!;
let token = 0; // cancels in-flight line playback when the screen changes

const href = (...p: string[]) => `#/${p.join('/')}`;
/** Placeholder markup for a shapes board; call drawBoard afterwards. */
const boardSlot = (id: string, b?: PlanBoard, hero = false) => (b ? `<div class="board-wrap ${hero ? 'hero' : 'small'}"><div id="${id}" class="cg-wrap"></div></div>` : '');
function drawBoard(id: string, o: Opening, v: Variation, b?: PlanBoard) {
  const el = document.getElementById(id);
  if (el && b) staticBoard(el, o.color, fenAfter(v.moves.map(m => m.san), b.ply), b.shapes);
}
/** Words come first; a board is one tap away for when a picture really helps. */
const boardFold = (id: string, b?: PlanBoard, label = 'Show on the board') => (b
  ? `<details class="more" id="${id}-fold"><summary>${label}</summary><div class="board-wrap hero"><div id="${id}" class="cg-wrap"></div></div></details>` : '');
/** Draw the folded board the first time it is opened (Chessground needs a visible, sized element). */
function drawOnOpen(id: string, o: Opening, v: Variation | undefined, b?: PlanBoard) {
  const d = document.getElementById(`${id}-fold`) as HTMLDetailsElement | null;
  if (!d || !v || !b) return;
  d.addEventListener('toggle', () => { if (d.open && !document.getElementById(id)!.firstChild) drawBoard(id, o, v, b); });
}
/** First sentence of a text, for the one-line takeaway under a hero board; the rest goes behind a fold. */
const splitLead = (text: string): [string, string] => {
  const m = text.match(/^(.+?[.!?])(\s+|$)/s);
  return m ? [m[1], text.slice(m[0].length)] : [text, ''];
};
const fold = (rest: string, list: string[], label: string) => (rest || list.length)
  ? `<details class="more"><summary>${label}</summary>${rest ? `<p>${esc(rest)}</p>` : ''}${list.length ? `<ul>${list.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</details>` : '';
/** The move-by-move picture of a line, folded away until asked for; it is drawn the first time it opens. */
const viewFold = (id: string) => `<details class="more" id="${id}-fold"><summary>Walk the line on the board</summary>${lineViewerSlot(id)}</details>`;
function mountOnOpen(id: string, o: Opening, v: Variation) {
  const d = document.getElementById(`${id}-fold`) as HTMLDetailsElement | null, host = document.getElementById(id);
  if (d && host) d.addEventListener('toggle', () => { if (d.open && !host.firstChild) mountLineViewer(host, o, v); });
}
const goalVariation = (o: Opening) => o.variations.find(v => v.id === o.goal.board?.variation);
const masteryOf = (o: Opening, v: Variation) => {
  const p = getProgress(), k = key(o, v);
  return lineMastery(k, o.color, v.moves.length, [...p.attempts, ...gameAttempts(p.games, k)], p.cards[k]);
};
/** Check every badge against the current state and store the new ones. Returns the ids that were just earned. */
const refreshBadges = () => grantBadges(earnedNow({
  xp: getProgress().xp, levels: openings.flatMap(o => o.variations.map(v => masteryOf(o, v).level))
}));
const masteredKeys = () => openings.flatMap(o => o.variations.filter(v => masteryOf(o, v).level === 'Mastered').map(v => key(o, v)));
const takeSnapshot = (): Snapshot => { refreshBadges(); const p = getProgress(); return snapshot(p.xp, Object.keys(p.badges), masteredKeys(), fixCounts(getFixes()).cleared); };
const lineName = (k: string) => { const [oid, vid] = k.split('/'); const o = findOpening(oid), v = o && findVariation(o, vid); return o && v ? `${o.name}: ${v.name}` : k; };

/** The session's running tally (moves, combo, XP). Reset at the start of each Practice run and each Drill session. */
let tally: Tally = newTally();
/** Instant feedback for one move: a floating +XP, the combo chip and a haptic tap. A wrong move just clears the chip, quietly. */
function feel(a: { ok: 0 | 1; h: 0 | 1 }) {
  tally = tallyMove(tally, a);
  if (a.ok) { const mark = isComboMark(tally.combo); floatXp(xpForAttempt(a)); showCombo(tally.combo, mark); heat(tally.combo); play(mark ? 'mark' : 'right', tally.combo); buzz(mark ? HAPTIC.mark : HAPTIC.right); }
  else { showCombo(0); heat(0, true); play('wrong'); buzz(HAPTIC.wrong); }
}
const sparks = (o: Opening) => (to: string) => burst(to, o.color, tally.combo + 1);
/** The milestones in a summary, as short lines (gains only). */
const wins = (s: Summary) => [
  s.level ? `New title: <b>${esc(s.level)}</b>` : '',
  ...s.mastered.map(k => `Mastered <b>${esc(lineName(k))}</b>`),
  s.cleared ? `Cleared <b>${s.cleared}</b> ${s.cleared === 1 ? 'mistake' : 'mistakes'} from your games` : '',
  s.goal.reachedNow ? `Daily goal reached` : '',
  ...s.badges.map(b => `Badge: <b>${esc(b)}</b>`)
].filter(Boolean);
function celebrate(s: Summary) {
  if (!hasMilestone(s)) return;
  buzz(HAPTIC.win); play('win');
  if (s.mastered.length) { masteryCelebration(lineName(s.mastered[0]), s.mastered.length - 1); return; }
  confetti();
  toast(wins(s)[0]);
}
const goalKey = (o: Opening) => `goal:${o.id}`;
const lookup = (k: string): [Opening, Variation] | undefined => {
  const [oid, vid] = k.split('/'); const o = findOpening(oid); const v = o && findVariation(o, vid);
  return o && v && !isShelved(o.id) ? [o, v] : undefined; // saved-for-later openings stay out of Drill and Mistakes
};

const SYNC_TEXT: Record<SyncStatus, string> = {
  off: 'Sync is off.', ok: 'Synced.', unauthorized: 'Wrong token. Tap Set up sync again.', offline: 'Could not reach the server.'
};
let syncText = '';
async function runSync(rerender: boolean) {
  const status = await syncNow();
  syncText = SYNC_TEXT[status];
  if (status === 'unauthorized') await setToken('');
  const screen = location.hash.slice(2);
  if (rerender && (!screen || screen === 'settings')) route();
  else { const el = document.getElementById('sync-msg'); if (el) el.textContent = syncText; }
}

const ICON = {
  flame: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 2-3 1-7 1-10z" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M8 5l12 7-12 7z" fill="currentColor"/></svg>',
  drill: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5"/></svg>',
  spots: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/></svg>',
  ask: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/><path d="M10 10a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5"/></svg>',
  games: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 21h10M8 18h8l-1-6 3-3-4-1-1-4-3 4-3 2 3 2z"/></svg>'
};
const tile = (to: string, icon: string, label: string, n: number) => `<a class="tile" href="${to}" aria-label="${label}${n ? `: ${n}` : ''}">${icon}${n ? `<b>${n}</b>` : ''}</a>`;
const shownOpenings = () => {
  const byOpening = getProgress().games?.byOpening ?? {};
  return openings.filter(o => !isShelved(o.id)).slice()
    .sort((a, b) => (byOpening[b.id]?.losses ?? 0) - (byOpening[a.id]?.losses ?? 0)); // most games lost in your own games first
};
const coverageOf = (o: Opening) => Math.round(o.variations.reduce((sum, v) => sum + LEVELS.indexOf(masteryOf(o, v).level) / (LEVELS.length - 1), 0) / Math.max(1, o.variations.length) * 100);
const lineState = (o: Opening, v: Variation) => (masteryOf(o, v).level === 'Mastered' ? 'gold' : isLearned(key(o, v)) ? 'done' : masteryOf(o, v).level === 'New' ? 'new' : 'going');

function home() {
  const due = dueKeys().filter(k => lookup(k)).length + dueFixes(getFixes()).filter(f => lookup(f.k)).length;
  const trouble = troubleSpots(getProgress().attempts, lookup).length;
  const waiting = getProgress().questions.filter(q => !answers[q.id]).length;
  const fromGames = fixCounts(getFixes()).open;
  refreshBadges(); // still earned quietly in the background
  const prog = getProgress(), lv = levelFor(totalXp(prog.xp));
  let levelUp = false; // best effort: the last level shown is kept on this device only
  try { const seen = Number(localStorage.getItem('level-seen') ?? 0); levelUp = seen > 0 && lv.n > seen; localStorage.setItem('level-seen', String(lv.n)); } catch { /* storage unavailable */ }
  const today = prog.xp[dayKey()] ?? 0, st = streaks(prog.xp);
  const goalPct = Math.min(100, Math.round((today / DAILY_GOAL) * 100));
  const saved = openings.filter(o => isShelved(o.id));
  const shown = shownOpenings();
  app.innerHTML = `
  <main class="page home">
    <div class="row between head"><h1 class="sr">Opening Goals</h1>
      <span class="flame${st.current && today ? ' lit' : ''}" aria-label="${st.current}-day streak">${ICON.flame}${st.current}</span>
      <span class="ring" style="--p:${goalPct}" role="img" aria-label="${today} of ${DAILY_GOAL} XP today"><b>${today >= DAILY_GOAL ? '✓' : today}</b></span>
      <span class="spacer"></span>${soundButton()}<a class="gear" href="${href('settings')}" aria-label="Settings">${GEAR}</a></div>
    <div class="rank"><b>${esc(lv.title)}</b>${levelUp ? '<span class="tag">Level up!</span>' : ''}${lv.next ? `<span>${lv.span - lv.into} XP to ${esc(lv.next)}</span>` : ''}
      <div class="goal"><i style="width:${lv.span ? Math.round((lv.into / lv.span) * 100) : 100}%"></i></div></div>
    <a class="playcard" href="${href('flow')}"><span class="knight" aria-hidden="true">♞</span><strong>Play</strong><em>${ICON.play}</em></a>
    <nav class="tiles">${tile(href('drill'), ICON.drill, 'Drill', due)}${tile(href('mistakes'), ICON.spots, 'Tricky spots', trouble)}${tile(href('ask'), ICON.ask, 'Questions', waiting)}${fromGames ? tile(href('games'), ICON.games, 'From your games', fromGames) : ''}</nav>
    <div class="map">
    ${shown.map((o, i) => {
      const coverage = coverageOf(o), gv = goalVariation(o);
      return `<div class="node">
        <a class="island" href="${href('o', o.id)}" style="--p:${coverage}">
          <span class="frame">${o.goal.board && gv ? `<span class="home-thumb"><span id="home-board-${i}" class="cg-wrap"></span></span>` : `<span class="dot ${o.color}"></span>`}</span>
          <b>${esc(o.name)}</b>${o.status === 'draft' ? '<small>draft</small>' : ''}<span class="sr"> ${coverage}% covered</span></a>
        <div class="pips" aria-hidden="true">${o.variations.map(v => `<i class="pip ${lineState(o, v)}"></i>`).join('')}</div>
      </div>`;
    }).join('')}
    </div>
    ${saved.length ? `<details class="more saved"><summary>Saved for later · ${saved.length}</summary>
      ${saved.map(o => `<div class="saved-row"><a href="${href('o', o.id)}"><b>${esc(o.name)}</b></a>
        <button class="pill" type="button" data-back="${o.id}">Bring back</button></div>`).join('')}</details>` : ''}
  </main>`;
  shown.forEach((o, i) => { const gv = goalVariation(o); if (o.goal.board && gv) drawBoard(`home-board-${i}`, o, gv, o.goal.board); });
  app.querySelectorAll<HTMLButtonElement>('[data-back]').forEach(b => { b.onclick = () => { setShelved(b.dataset.back!, false); route(); }; });
}

/** The flagged moves as readable lines, newest first. Each carries the stable id (`opening/line#ply`) that HANDOFF.md and the content files use. */
function flaggedMoves() {
  return Object.entries(getProgress().flags).sort((x, y) => y[1] - x[1]).flatMap(([fk]) => {
    const [k, ply] = fk.split('#'), found = lookup(k), p = Number(ply), m = found?.[1].moves[p];
    if (!found || !m) return [];
    const [o, v] = found;
    return [{ fk, label: `${o.name} · ${v.name} · ${moveLabel(p, m.san)} (${fk}): ${m.note}` }];
  });
}

/** What the last Lichess import found, as readable lines (the worst spots first). */
function gameFindings() {
  const g = getProgress().games;
  if (!g?.games) return '';
  const seen = new Set<string>(); // one position can sit in several lines of an opening; list it once
  const rows = g.mistakes.flatMap(x => {
    const found = lookup(x.k), id = `${found?.[0].id}#${x.p}#${x.s}`;
    if (!found || seen.has(id)) return [];
    seen.add(id);
    return [`<li>${esc(found[0].name)} · ${esc(found[1].name)} · move ${Math.floor(x.p / 2) + 1}: you played <b>${esc(x.s)}</b> ${x.n}× (${x.w} won, ${x.d} drawn, ${x.l} lost)</li>`];
  }).slice(0, 8);
  return `<p class="muted">${g.games} games read for ${esc(g.user)} on ${esc(new Date(g.at).toLocaleDateString())}. You left your line on your own move in ${g.left} and followed it until the opponent left in ${g.kept}. Each import adds only games you have not imported yet. Practice and Drill now show these mistakes instead of the hand-written ones, on every move that has one.</p>
    ${rows.length ? `<ul>${rows.join('')}</ul><div class="row"><a class="btn primary" href="${href('games')}">Practice these</a></div>` : '<p class="muted">No deviations found. The hand-written mistakes stay.</p>'}`;
}

function settingsPage() {
  const flagged = flaggedMoves();
  app.innerHTML = `<main class="page"><a class="back" data-goback href="#/">← Home</a><h1>Settings</h1>
    <h2>Backup &amp; sync</h2>
    <div class="card"><p class="muted">Your progress lives on this device. Sync copies it to your own Cloudflare Worker so another device can pick it up; export keeps a copy you can paste somewhere safe.</p>
    <div class="row"><button class="btn" id="sync">${hasToken() ? 'Sync now' : 'Set up sync'}</button><span class="muted" id="sync-msg">${esc(syncText)}</span></div>
    <div class="row"><button class="btn" id="exp">Export progress</button><button class="btn" id="imp">Import</button></div></div>
    <h2>Your Lichess games</h2>
    <div class="card"><p class="muted">Reads your latest ${FIRST_GAMES} games from Lichess the first time, then only games you have not imported yet (looking at the newest ${LATER_GAMES}). It is free public data: no key, no password. Those mistakes then replace the hand-written ones in Practice and Drill. Nothing is sent anywhere but Lichess.</p>
    <input id="cc-user" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="Lichess username" aria-label="Lichess username" value="${esc(getProgress().games?.user ?? DEFAULT_CC_USER)}">
    <div class="row"><button class="btn primary" id="cc-go">${getProgress().games?.games ? 'Import new games' : 'Import games'}</button><button class="btn" id="cc-clear" ${getProgress().games?.games ? '' : 'disabled'}>Use hand-written again</button></div>
    <p class="muted" id="cc-msg" role="status"></p>${gameFindings()}</div>
    <h2>Flagged for more explanation</h2>
    <div class="card"><p class="muted">Moves you marked with "Need more explanation". Copy the list and paste it at the start of the next session (with sync on, they also travel with your progress) so the explanation gets written; clear it once handed over.</p>
    ${flagged.length ? `<ul>${flagged.map(f => `<li>${esc(f.label)}</li>`).join('')}</ul>` : '<p class="muted">Nothing flagged.</p>'}
    <div class="row"><button class="btn" id="fcopy" ${flagged.length ? '' : 'disabled'}>Copy list</button><button class="btn" id="fclear" ${flagged.length ? '' : 'disabled'}>Clear after hand-off</button></div></div>
  </main>`;
  document.getElementById('sync')!.onclick = async () => {
    if (!hasToken()) {
      const t = prompt('Paste your sync token (the SYNC_TOKEN you set on the Worker):');
      if (!t) return;
      await setToken(t);
    }
    await runSync(true);
  };
  document.getElementById('exp')!.onclick = async () => {
    const data = exportProgress();
    try { await navigator.clipboard.writeText(data); alert('Progress copied to the clipboard. Paste it somewhere safe.'); }
    catch { prompt('Copy your progress:', data); }
  };
  const ccMsg = (t: string) => { document.getElementById('cc-msg')!.textContent = t; };
  document.getElementById('cc-go')!.onclick = async () => {
    const user = (document.getElementById('cc-user') as HTMLInputElement).value.trim();
    if (!USERNAME.test(user)) return ccMsg('Type your Lichess username first.');
    if (!navigator.onLine) return ccMsg('You are offline. Try again with a connection.');
    const go = btn('cc-go'); go.disabled = true;
    try {
      const prev = getProgress().games, more = !!prev?.games && prev.ver === IMPORT_VERSION && prev.user.toLowerCase() === user.toLowerCase(); // same user again: only what is new (an import from before grading is read again in full)
      const raw = await fetchGames(user, { progress: ccMsg, max: more ? LATER_GAMES : FIRST_GAMES });
      const fresh = more ? raw.filter(g => (g.end_time ?? 0) > prev!.last) : raw;
      if (!fresh.length) { ccMsg(more ? 'No new games since your last import.' : 'No games found for that user.'); go.disabled = false; return; }
      const result = analyzeGames(fresh, user, openings);
      if (!more && !result.games) { ccMsg(`Found ${raw.length} games but none were standard chess played by ${user}.`); go.disabled = false; return; }
      setGames(more ? mergeImports(prev!, result) : result); settingsPage();
    } catch (e) { ccMsg(e instanceof Error ? e.message : 'Could not read your games.'); go.disabled = false; }
  };
  document.getElementById('cc-clear')!.onclick = () => { if (confirm('Go back to the hand-written mistakes?')) { const g = getProgress().games; setGames({ user: g?.user ?? '', at: Date.now(), last: 0, games: 0, left: 0, kept: 0, mistakes: [] }); settingsPage(); } };
  document.getElementById('fcopy')!.onclick = async () => {
    const text = `Moves flagged "need more explanation":\n${flagged.map(f => `- ${f.label}`).join('\n')}`;
    try { await navigator.clipboard.writeText(text); alert('Copied. Paste it into the next session.'); } catch { prompt('Copy this list:', text); }
  };
  document.getElementById('fclear')!.onclick = () => { if (confirm('Clear all flagged moves? Do this after you handed the list over.')) { clearFlags(); settingsPage(); } };
  document.getElementById('imp')!.onclick = () => {
    const raw = prompt('Paste exported progress:');
    if (raw) { try { importProgress(raw); route(); } catch { alert('That is not valid progress data.'); } }
  };
}

/** Where a question was asked: opening, line and move, from the move id. */
function questionContext(k?: string) {
  if (!k) return 'General question';
  const [vk, ply] = k.split('#'), found = lookup(vk), p = Number(ply), m = found?.[1].moves[p];
  return found && m ? `${found[0].name} · ${found[1].name} · ${moveLabel(p, m.san)}` : 'A move that has since changed';
}
const when = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function askPage() {
  const list = [...getProgress().questions].reverse();
  app.innerHTML = `<main class="page"><a class="back" data-goback href="#/">← Home</a><h1>Ask a question</h1>
    <p class="muted">Anything about an opening, a line or a move. Questions are stored with your progress and reviewed once a day; the answer appears here after the next update. To ask about one move, use "Ask a question" while you learn or practice it.</p>
    ${hasToken() ? '' : '<div class="card"><b>Sync is off.</b><p class="muted">The daily review reads questions from your synced copy, so set up sync in Settings first or it will never see them.</p></div>'}
    <div class="card"><textarea id="qtext" rows="3" maxlength="500" placeholder="Your question" aria-label="Your question"></textarea>
    <div class="row"><button class="btn primary" id="qsend">Send</button><button class="btn" id="qcopy">Copy</button><span class="muted" id="qmsg"></span></div></div>
    <div class="card"><b>Paste explanations from Claude</b><p class="muted">Paste a reply that has "EXPLANATION opening/line#ply" header lines. Each one is saved on this device, shown after you know that move in Learn, Practice and Drill, and copied to your D1 database every few minutes while sync is on. ${noteCount()} saved.</p>
    <textarea id="ntext" rows="4" placeholder="EXPLANATION bird/main-d5#4&#10;..." aria-label="Explanations to paste"></textarea>
    <div class="row"><button class="btn primary" id="nsave">Save explanations</button><span class="muted" id="nmsg"></span></div></div>
    <h2>Your questions</h2>
    ${list.length ? list.map(q => { const a = answers[q.id]; return `<div class="card"><div class="tag">${esc(questionContext(q.k))} · ${esc(when(q.t))}</div>
      <p><b>${esc(q.q)}</b></p>${a ? `<p>${esc(a.a)}</p><div class="muted">Answered ${esc(when(a.t))}</div>` : '<p class="muted">Waiting for the daily review.</p>'}</div>`; }).join('')
      : '<div class="card"><p class="muted">No questions yet.</p></div>'}
  </main>`;
  document.getElementById('qcopy')!.onclick = async () => {
    const el = document.getElementById('qtext') as HTMLTextAreaElement, msg = document.getElementById('qmsg')!;
    if (!el.value.trim()) { msg.textContent = 'Type a question first.'; return; }
    try { await navigator.clipboard.writeText(`Chess opening question (plain text reply, under 900 characters):\n${el.value.trim()}`); msg.textContent = 'Copied ✓'; }
    catch { el.focus(); el.select(); msg.textContent = 'Select all and copy.'; }
  };
  document.getElementById('qsend')!.onclick = () => {
    const el = document.getElementById('qtext') as HTMLTextAreaElement;
    if (addQuestion(el.value)) askPage(); else document.getElementById('qmsg')!.textContent = 'Type a question first.';
  };
  wireNotes();
}

function wireNotes() {
  document.getElementById('nsave')!.onclick = () => {
    const n = addNotes((document.getElementById('ntext') as HTMLTextAreaElement).value);
    document.getElementById('nmsg')!.textContent = n ? `Saved ${n}.` : 'No "EXPLANATION opening/line#ply" header found.';
  };
}

function mistakesPage() {
  const spots = troubleSpots(getProgress().attempts, lookup);
  const times = (n: number, what: string) => (n ? `${what} ${n}×` : '');
  app.innerHTML = `<main class="page"><a class="back" data-goback href="#/">← Home</a><h1>Mistakes</h1>
    <p class="muted">The positions that cost you the most in the last 30 days. The explanations come from the line itself and never show the answer.</p>
    ${spots.length ? spots.map((t, i) => { const [o, v] = lookup(t.k)!; return `<div class="card">
      <div class="tag">${esc(o.name)} · ${esc(v.name)}</div><b>Move ${Math.floor(t.p / 2) + 1}</b>
      <p id="trouble-text-${i}">${esc(t.last.text)}</p><span class="tag" id="trouble-ai-${i}" hidden>AI-generated explanation</span>
      ${boardFold('trouble-' + i, { ply: t.p, shapes: [] }, 'Show the position')}
      <div class="muted">${[times(t.count, 'Wrong'), times(t.hints, 'Hint'), times(t.slow, 'Slow')].filter(Boolean).join(' · ')}</div>
      <div class="row"><a class="btn primary" href="${href('practice', o.id, v.id)}">Practice this line</a></div></div>`; }).join('')
      : `<div class="card"><b>No trouble spots right now.</b><p class="muted">Mistakes, hints and slow moves from Practice and Drill show up here.</p></div>`}
  </main>`;
  spots.forEach((t, i) => { const [o, v] = lookup(t.k)!; drawOnOpen('trouble-' + i, o, v, { ply: t.p, shapes: [] }); });
  // Optional: rephrase the rule-based text with Workers AI (only when sync is set up, so the Worker accepts us). Any failure keeps the rule-based text.
  if (!hasToken() || !navigator.onLine) return;
  const my = token;
  spots.forEach(async (t, i) => {
    const [o, v] = lookup(t.k)!;
    const text = await aiExplain({ opening: o.name, line: v.name, plan: o.goal.title, side: o.color, moveNumber: Math.floor(t.p / 2) + 1,
      kind: t.last.kind, ...(t.played ? { played: t.played } : {}), wrong: t.count, hints: t.hints, slow: t.slow, rule: t.last.text });
    const el = document.getElementById(`trouble-text-${i}`), tag = document.getElementById(`trouble-ai-${i}`);
    if (text && el && tag && my === token) { el.textContent = text; tag.hidden = false; }
  });
}

/** Each distinct game mistake with its review card, joined to the game data (counts, follow-up) and the line it belongs to. */
function fixSpots() {
  const byId = new Map<string, GameMistake>();
  for (const x of getProgress().games?.mistakes ?? []) { const id = fixId(x); if (!byId.has(id)) byId.set(id, x); }
  return Object.values(getFixes()).flatMap(f => { const x = byId.get(f.id), found = lookup(f.k); return x && found ? [{ f, x, o: found[0], v: found[1], gr: gradeOf(x, found[0].color) }] : []; });
}
type Spot = ReturnType<typeof fixSpots>[number];

/** The newest games read, each tagged with the worst grade found in it (see `GameSummary`); result only when nothing in it was graded. */
function recentGamesCard(g?: GameImport) {
  if (!g?.recent?.length) return '';
  const resText = { w: 'Won', d: 'Drawn', l: 'Lost' } as const;
  const rows = g.recent.map(x => `<li>${esc(when(x.t))} vs. ${esc(x.opponent || '?')} — ${resText[x.res]}
      ${x.grade ? `<span class="grade ${x.grade}">${esc(x.label ?? '')} ${esc(x.mark ?? '')}</span>` : x.deviated ? '<span class="muted">left the line, not graded</span>' : ''}
      ${x.u ? `<a href="${esc(x.u)}" target="_blank" rel="noopener">Open</a>` : ''}</li>`).join('');
  return `<h2>Recent games</h2><div class="card"><ul class="recent-games">${rows}</ul></div>`;
}

function gamesPage() {
  const all = fixSpots(), g = getProgress().games, now = Date.now();
  // open ones first: due before not due, then the ones that cost the most
  const open = all.filter(s => isOpen(s.f)).sort((a, b) => (+(+b.f.card.due <= now) - +(+a.f.card.due <= now)) || b.x.n - a.x.n).slice(0, 30);
  const cleared = all.filter(s => !isOpen(s.f)).sort((a, b) => b.f.clearedAt! - a.f.clearedAt!);
  const c = fixCounts(getFixes(), now), total = c.open + c.cleared;
  const summary = total ? `<div class="card"><b>${c.cleared} of ${total} mistakes cleared</b>
      <div class="goal"><i style="width:${Math.round((c.cleared / total) * 100)}%"></i></div>
      <p class="muted">A mistake is cleared when you play the right move cleanly on ${FIX_DAYS} different days and the scheduler says you will remember it for weeks. Playing the line's move in a later game counts too. Repeat the mistake in a game and it comes back.</p>
      <div class="row">${c.due ? `<a class="btn primary" href="${href('drill')}">Drill ${c.due} due now</a>` : '<span class="muted">Nothing due right now.</span>'}</div></div>` : '';
  const line = (s: Spot) => {
    const own = s.v.moves[s.x.p], mine = own.eval * (s.o.color === 'white' ? 1 : -1), e = s.gr;
    const top = e && e.best.san !== own.san && e.best.mine - mine >= 0.2 ? ` The engine's top move here is ${esc(e.best.san)} (${fmtEval(e.best.mine)}).` : '';
    return `<p><b>Your line plays ${esc(own.san)}</b> <span class="muted">(${fmtEval(mine)} for you)</span><br>${esc(own.note)}${top}</p>`;
  };
  const dots = (s: Spot) => `<span class="dots" aria-label="Clean on ${s.f.days.length} of ${FIX_DAYS} days">${Array.from({ length: FIX_DAYS }, (_, i) => `<i class="${i < s.f.days.length ? 'on' : ''}"></i>`).join('')}</span>`;
  const card = (s: Spot, i: number) => `<div class="card"><div class="tag">${esc(s.o.name)} · ${esc(s.v.name)}</div>
      <b>Move ${Math.floor(s.x.p / 2) + 1}: you played ${esc(s.x.s)}${s.gr ? ` <span class="grade ${s.gr.grade}">${esc(s.gr.label)} ${esc(s.gr.mark)}</span>` : ''}</b>
      <div class="fix-state">${isOpen(s.f) ? `${dots(s)}<span class="${+s.f.card.due <= now ? 'due' : 'muted'}">${esc(whenText(s.f, now))}</span>` : `<span class="cleared">Cleared ✓ ${esc(when(s.f.clearedAt!))}</span>`}</div>
      <p>${esc(gameMistakeText(s.x, s.gr))}</p>
      ${line(s)}
      ${s.x.line.length ? `<p class="muted">What followed in your game: ${esc(s.x.line.join(' '))}</p>` : ''}
      ${boardFold('game-' + i, { ply: s.x.p, shapes: [] }, 'Show the position')}
      <div class="row"><a class="btn primary" href="${href('fix', s.o.id, s.v.id, String(s.x.p), encodeURIComponent(s.x.s))}">Show me</a>${isOpen(s.f) ? `<a class="btn" href="${href('fixit', encodeURIComponent(s.f.id))}">Drill this one</a>` : ''}<a class="btn" href="${href('practice', s.o.id, s.v.id, String(s.x.p))}">Practice the line</a>${s.x.u ? `<a class="btn" href="${esc(s.x.u)}" target="_blank" rel="noopener">Open the game</a>` : ''}</div></div>`;
  const shown = [...open, ...cleared];
  app.innerHTML = `<main class="page"><a class="back" data-goback href="#/">← Home</a><h1>From your games</h1>
    <p class="muted">Each place you left your line in your own Lichess games is a mistake to clear. They come back in Drill on a schedule.</p>
    ${recentGamesCard(g)}
    ${summary}
    ${open.length ? open.map((s, i) => card(s, i)).join('') : total ? '<div class="card"><b>All clear.</b><p class="muted">Every mistake from your games is cleared. New ones appear when you import more games.</p></div>' : `<div class="card"><b>${g?.games ? 'No deviations found.' : 'No games imported yet.'}</b><p class="muted">${g?.games ? 'You followed your lines in the games read.' : 'Import your Lichess games in Settings.'}</p><div class="row"><a class="btn" href="${href('settings')}">Settings</a></div></div>`}
    ${cleared.length ? `<details class="more"><summary>Cleared · ${cleared.length}</summary>${cleared.map((s, i) => card(s, open.length + i)).join('')}</details>` : ''}
  </main>`;
  shown.forEach((s, i) => drawOnOpen('game-' + i, s.o, s.v, { ply: s.x.p, shapes: [] }));
}

/** The visual walkthrough of one mistake from a game: the moves so far, your move, why it tempted you, why it fails, what to play. */
function fixPage(o: Opening, v: Variation, ply: number, san: string) {
  const my = ++token, story = explainMistake(o, v, ply, san);
  if (!story) { app.innerHTML = `<main class="page"><a class="back" data-goback href="${href('games')}">← Back</a><h1>Mistake</h1><div class="card"><b>That position is no longer in your lines.</b></div></main>`; return; }
  mountMistakeStory(app, story, { o, v, backHref: href('games'), practiceHref: href('practice', o.id, v.id, String(ply)) }, () => my === token);
}

function openingPage(o: Opening) {
  const branch = branchPlies(o.variations.map(v => v.moves.map(m => m.san)));
  const order = o.variations.map((_, i) => i).sort((a, b) => branch[a] - branch[b] || a - b); // down the trunk, by where each line leaves the others
  app.innerHTML = `
  <main class="page opening-page"><div class="row between head"><a class="back" data-goback href="#/" aria-label="Openings">←</a><h1>${esc(o.name)}</h1>
    <button class="pill shelve" type="button" id="shelve" aria-pressed="${isShelved(o.id)}" aria-label="${isShelved(o.id) ? 'Bring back' : 'Save for later'}"><svg viewBox="0 0 24 24" width="22" height="22" fill="${isShelved(o.id) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg></button></div>
    ${o.goal.board && goalVariation(o) ? '<div class="board-wrap hero"><div id="goal-board" class="cg-wrap"></div></div>' : ''}
    <details class="more"><summary>Goal</summary><p>${esc(o.summary)}</p><h3>${esc(o.goal.title)}</h3><p>${esc(o.goal.text)}</p><ul>${o.goal.plans.map(p => `<li>${esc(p)}</li>`).join('')}</ul></details>
    <div class="lines">
    ${order.map(i => {
      const v = o.variations[i], m = masteryOf(o, v), ply = branch[i];
      return `<div class="linecard ${lineState(o, v)}">
        <span class="fork">${moveLabel(ply, v.moves[ply].san)}</span>
        <a href="${href('practice', o.id, v.id)}" aria-label="Practice ${esc(v.name)}"><span class="mini"><span id="line-board-${i}" class="cg-wrap"></span></span><b>${esc(v.name.replace(/\s*\([^)]*\)\s*$/, ''))}${checkOf(o, v)}</b></a>
        <details class="more"><summary aria-label="About ${esc(v.name)}">i</summary><h3>${esc(v.name)}</h3><p>${esc(v.strategy)}</p>
          ${lineReach(o, v) !== undefined ? `<p class="muted">${esc(reachText(lineReach(o, v)))}</p>` : ''}
          <p class="muted">${m.level}. ${m.hint}</p>${viewFold('lv-' + i)}</details>
      </div>`;
    }).join('')}
    </div>
    <a class="fab" href="${href('practice', o.id, nextLine(o).id)}" aria-label="Play the next line">${ICON.play}</a>
  </main>`;
  const gv = goalVariation(o);
  if (o.goal.board && gv) drawBoard('goal-board', o, gv, o.goal.board);
  o.variations.forEach((v, i) => {
    const el = document.getElementById(`line-board-${i}`);
    if (el) staticBoard(el, o.color, fenAfter(v.moves.map(m => m.san), branch[i] + 1), []);
    mountOnOpen('lv-' + i, o, v);
  });
  document.getElementById('shelve')!.onclick = () => { setShelved(o.id, !isShelved(o.id)); goTo('#/'); };
}

/** Mode switcher: Practice and Drill. Perfected = Mastered level; combo = the all-time Drill streak. */
const lineMenu = (o: Opening, v: Variation) => {
  const perfected = o.variations.filter(x => masteryOf(o, x).level === 'Mastered').length;
  return [
    { label: 'Practice', href: href('practice', o.id, v.id), active: true, stat: `${perfected}/${o.variations.length} mastered` },
    { label: 'Drill', href: href('drill'), active: false, stat: `×${getProgress().bestCombo} best combo` },
  ];
};

/** Green ✓ once the line was played through with no mistakes and no hints; gold ✓ once Mastered. */
const checkOf = (o: Opening, v: Variation) =>
  masteryOf(o, v).level === 'Mastered' ? '<span class="check gold" title="Mastered" aria-label="Mastered">✓</span>'
  : isLearned(key(o, v)) ? '<span class="check green" title="Played with no mistakes" aria-label="Played with no mistakes">✓</span>' : '';

/** The line picker (#n ⌄) in the board header: every variation of this opening, for the given mode. */
const linePicks = (o: Opening, v: Variation) => o.variations.map(x => ({
  label: x.name, href: href('practice', o.id, x.id), active: x.id === v.id,
  mark: masteryOf(o, x).level === 'Mastered' ? 'gold' as const : isLearned(key(o, x)) ? 'green' as const : undefined,
  moves: x.moves.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + m.san).join(' ')
}));
/** The line "Start learning" opens: the first one not learned yet, else the first. */
const nextLine = (o: Opening) => o.variations.find(v => !isLearned(key(o, v))) ?? o.variations[0];

const btn = (id: string) => document.getElementById(id) as HTMLButtonElement;
const ui = (): Ui => ({ board: document.getElementById('board')!, hint: btn('hint'), prev: btn('prev'), fwd: btn('fwd'), resume: (document.getElementById('resume') as HTMLButtonElement | null) ?? undefined, why: (document.getElementById('why') as HTMLButtonElement | null) ?? undefined, flag: (document.getElementById('flag') as HTMLButtonElement | null) ?? undefined, ask: (document.getElementById('ask') as HTMLButtonElement | null) ?? undefined, paste: (document.getElementById('paste') as HTMLButtonElement | null) ?? undefined });
const hintBtn = `<button class="ctl" id="prev" aria-label="Back one move">‹</button><button class="ctl" id="hint" aria-label="Hint"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0c-.6.5-.5 1-.5 1.5H9c0-.5.1-1-.5-1.5z"/></svg></button><button class="ctl" id="fwd" aria-label="Forward one move">›</button><button class="btn primary" id="resume" hidden>Back to the line</button><button class="btn" id="ask" aria-label="Ask a question"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/><path d="M10 10a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5"/></svg></button><details class="more inline"><summary aria-label="More">⋯</summary><button class="btn" id="paste">Paste explanation</button></details>`;

const endBtns = `<button class="btn primary" id="again" hidden>Again</button><button class="btn" id="done" hidden>Done</button>`;

async function practice(o: Opening, v: Variation, startPly?: number) {
  const my = ++token;
  app.innerHTML = screenShell('Practice', esc(o.name), `${hintBtn}${endBtns}`, lineMenu(o, v), linePicks(o, v));
  const run = async () => {
    btn('again').hidden = true; btn('done').hidden = true;
    const before = takeSnapshot(); tally = newTally();
    const mistakes = await playLine(ui(), o, v, { stopped: () => my !== token, onSquare: sparks(o), ...(startPly ? { startPly } : {}), onAttempt: a => { logAttempt({ ...a, k: key(o, v), m: 'p', ...(startPly ? { o: 1 as const } : {}) }); feel(a); } });
    if (my !== token) return;
    if (!startPly) { startCard(key(o, v)); if (mistakes === 0) { markLearned(key(o, v)); awardLineBonus(); } } // starting mid-line is a spot check, not a whole line
    const s = summarize(before, takeSnapshot(), tally, getProgress().xp);
    document.getElementById('msg')?.insertAdjacentHTML('beforeend', `<div class="stat">+${s.xp} XP${s.best >= 2 ? ` · best run ×${s.best}` : ''} · ${s.goal.today >= s.goal.target ? 'daily goal done' : `${s.goal.today}/${s.goal.target} today`}</div>`);
    celebrate(s);
    btn('again').hidden = false; btn('done').hidden = false;
    if (!startPly) void openPlan(o, v, { delay: 900 });
    btn('done').onclick = () => goTo(startPly ? href('games') : '#/');
    btn('again').onclick = () => { app.innerHTML = screenShell('Practice', esc(o.name), `${hintBtn}${endBtns}`, lineMenu(o, v), linePicks(o, v)); void run(); };
  };
  void run();
}

/** Wait for "Next" or "That's enough for today"; true means keep going. */
const goOn = () => new Promise<boolean>(res => {
  const b = btn('nextline'), e = btn('enough');
  b.hidden = false; e.hidden = false;
  b.onclick = () => res(true); e.onclick = () => res(false);
});
const MAX_FIX_PER_DRILL = 3; // game mistakes asked first in a Drill session; the rest of the cap goes to lines

/** Review game mistakes one at a time. Only the position where the owner slipped is asked, not the rest of the line. The answer is scheduled by FSRS. */
async function reviewFixes(ids: string[], my: number, title = 'A mistake from your games'): Promise<{ done: number; more: boolean }> {
  let done = 0;
  for (const id of ids) {
    const f = getFixes()[id], found = f && lookup(f.k);
    if (!f || !found) continue;
    const [o, v] = found;
    app.innerHTML = screenShell(title, esc(o.name), `${hintBtn}<button class="btn primary" id="nextline" hidden>Next</button><button class="btn" id="enough" hidden>That's enough for today</button>`, lineMenu(o, v).map(m => ({ ...m, active: false })));
    let wrong = 0, hinted = false, ms = 0;
    showCombo(tally.combo);
    await playLine(ui(), o, v, { stopped: () => my !== token, onSquare: sparks(o), startPly: f.p, single: true, onAttempt: a => {
      logAttempt({ ...a, k: f.k, m: 'd', o: 1 }); feel(a);
      if (!a.ok) wrong++; else { hinted = hinted || !!a.h; ms = a.ms; }
    } });
    if (my !== token) return { done, more: false };
    const nf = reviewFix(id, wrong ? Rating.Again : hinted || ms > SLOW_MS ? Rating.Hard : Rating.Good);
    done++;
    const msg = document.getElementById('msg');
    if (msg && nf) msg.insertAdjacentHTML('beforeend', `<div class="stat">${nf.clearedAt ? '<b>Cleared ✓</b> You have this one.' : `${esc(whenText(nf))} · clean on ${nf.days.length} of ${FIX_DAYS} days`}</div>`);
    if (nf?.clearedAt && !f.clearedAt) { confetti(); buzz(HAPTIC.win); }
    if (!(await goOn()) || my !== token) return { done, more: false };
  }
  return { done, more: true };
}

/** One mistake on its own, from the "From your games" list. */
async function fixDrillOne(id: string) {
  const my = ++token;
  if (!getFixes()[id]) { location.hash = href('games'); return; }
  tally = newTally();
  await reviewFixes([id], my);
  if (my === token) location.hash = href('games');
}

async function drill() {
  const my = ++token;
  const allDue = dueKeys().filter(k => lookup(k));
  const fixIds = dueFixes(getFixes()).filter(f => lookup(f.k)).slice(0, MAX_FIX_PER_DRILL).map(f => f.id); // game mistakes come first
  const queue = allDue.slice(0, DRILL_CAP - fixIds.length);
  if (!queue.length && !fixIds.length) {
    const learned = Object.keys(getProgress().cards).length;
    app.innerHTML = `<main class="page"><a class="back" data-goback href="#/">← Home</a><h1>Drill</h1>
      <div class="card"><b>${learned ? 'Nothing is due right now.' : 'Nothing to drill yet.'}</b>
      <p class="muted">${learned ? 'Come back later; the scheduler will bring lines back just before you would forget them.' : 'Finish a line in Practice and it will appear here.'}</p></div><a class="btn primary big" href="${href('flow')}">Keep playing</a></main>`;
    return;
  }
  let combo = 0, played = 0, fixesDone = 0, stopped = false;
  const before = takeSnapshot(); tally = newTally();
  if (fixIds.length) {
    const r = await reviewFixes(fixIds, my);
    if (my !== token) return;
    fixesDone = r.done; stopped = !r.more;
  }
  for (const k of stopped ? [] : queue) {
    const [o, v] = lookup(k)!;
    app.innerHTML = screenShell('Drill', `${esc(o.name)}`, `${hintBtn}<button class="btn primary" id="nextline" hidden>Next</button><button class="btn" id="enough" hidden>That's enough for today</button>`, lineMenu(o, v).map(m => ({ ...m, active: false })));
    showCombo(tally.combo); // the run of correct moves carries across lines in one sitting
    const mistakes = await playLine(ui(), o, v, { stopped: () => my !== token, onSquare: sparks(o), onAttempt: a => { logAttempt({ ...a, k: key(o, v), m: 'd' }); feel(a); } });
    if (my !== token) return;
    review(k, mistakes);
    if (mistakes === 0) awardLineBonus();
    combo = mistakes === 0 ? combo + 1 : 0; setBestCombo(combo);
    played++;
    await openPlan(o, v, { delay: 700 });
    if (my !== token) return;
    const more = await goOn();
    if (my !== token) return;
    if (!more) break;
    // Once a line is familiar, check it from the middle once a day. This feeds mastery only; it does not reschedule the line.
    const m = masteryOf(o, v), from = pickSpotCheck(m);
    if (LEVELS.indexOf(m.level) >= 2 && from !== undefined && !hadSpotCheckToday(k, getProgress().attempts)) {
      app.innerHTML = screenShell('Spot check', esc(o.name), `${hintBtn}<button class="btn primary" id="nextline" hidden>Next</button><button class="btn" id="enough" hidden>That's enough for today</button>`, lineMenu(o, v).map(m => ({ ...m, active: false })));
      showCombo(tally.combo);
      await playLine(ui(), o, v, { stopped: () => my !== token, onSquare: sparks(o), startPly: from, onAttempt: a => { logAttempt({ ...a, k, m: 'd', o: 1 }); feel(a); } });
      if (my !== token) return;
      if (!(await goOn())) break;
      if (my !== token) return;
    }
  }
  const left = allDue.length - played + dueFixes(getFixes()).filter(f => lookup(f.k)).length;
  const parts = [played ? `${played} ${played === 1 ? 'line' : 'lines'}` : '', fixesDone ? `${fixesDone} ${fixesDone === 1 ? 'mistake' : 'mistakes'} from your games` : ''].filter(Boolean).join(' and ');
  const s = summarize(before, takeSnapshot(), tally, getProgress().xp), w = wins(s);
  const goalPct = Math.min(100, Math.round((s.goal.today / s.goal.target) * 100));
  app.innerHTML = `<main class="page summary"><h1>Session complete</h1><div class="card"><div class="big-num">+${s.xp} XP</div><b>${parts || 'Nothing'} played.</b>
    <div class="stats"><div><b>${s.accuracy ?? '–'}${s.accuracy === undefined ? '' : '%'}</b><span>first-try moves</span></div><div><b>×${s.best}</b><span>best run</span></div><div><b>${s.streak}</b><span>day streak</span></div></div>
    <div class="streak"><span>Today</span><span>${s.goal.today >= s.goal.target ? '<b>Daily goal done</b>' : `<b>${s.goal.today}</b>/${s.goal.target} XP`}</span></div>
    <div class="goal today"><i style="width:${goalPct}%"></i></div>
    ${w.length ? `<ul class="wins">${w.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
    <p class="muted">${left > 0 ? 'The rest will be waiting whenever you feel like more.' : 'Everything is up to date. Come back whenever you like.'}</p></div>
    <a class="btn primary big" href="#/" data-goto>Done</a>${left > 0 ? `<a class="btn big" href="${href('drill')}">A few more</a>` : ''}</main>`;
  celebrate(s);
}

const NEXT_MS = 2600;
const recent: string[] = []; // lines played this visit, so Stop then Play does not serve the same one again
/** Count down on the Next button after a clean line; it waits while anything is open over the board. A tap goes at once. */
const autoNext = (my: number, clean: boolean) => new Promise<boolean>(res => {
  const n = btn('nextline'), e = btn('enough');
  n.hidden = false; e.hidden = false;
  let left = NEXT_MS, timer: ReturnType<typeof setInterval> | undefined;
  const done = (go: boolean) => { clearInterval(timer); res(go); };
  n.onclick = () => done(true); e.onclick = () => done(false);
  if (!clean) return; // after a slip, take your time
  n.classList.add('counting'); n.style.setProperty('--left', '0');
  timer = setInterval(() => {
    if (my !== token) return done(false);
    if (document.hidden || document.querySelector('.mv-overlay, .mastery-pop, .msg.open, details[open]')) return;
    left -= 100; n.style.setProperty('--left', String(Math.round(100 - (left / NEXT_MS) * 100)));
    if (left <= 0) done(true);
  }, 100);
});

/** Endless play: one line after another until you say stop. Due lines count as reviews; extra rounds leave the review schedule alone. */
async function flow() {
  const my = ++token;
  let run = 0, rounds = 0;
  tally = newTally();
  while (my === token) {
    const due = new Set(dueKeys());
    const lines = shownOpenings().flatMap(o => o.variations.map(v => ({ k: key(o, v), due: due.has(key(o, v)), learned: isLearned(key(o, v)), level: LEVELS.indexOf(masteryOf(o, v).level) })));
    const pick = nextRound(lines, recent);
    const found = pick && lookup(pick.k);
    if (!pick || !found) { goTo('#/'); return; }
    const [o, v] = found;
    recent.push(pick.k); rounds++;
    app.innerHTML = screenShell(`Round ${rounds}`, esc(o.name), `${hintBtn}<button class="btn primary" id="nextline" hidden>Next</button><button class="btn" id="plan" hidden>Plan</button><button class="btn" id="enough" hidden>Stop</button>`);
    showCombo(tally.combo); heat(tally.combo, false, false);
    const before = takeSnapshot();
    const mistakes = await playLine(ui(), o, v, { stopped: () => my !== token, onSquare: sparks(o), onAttempt: a => { logAttempt({ ...a, k: pick.k, m: pick.due ? 'd' : 'p' }); feel(a); } });
    if (my !== token) return;
    if (pick.due) review(pick.k, mistakes); else startCard(pick.k);
    if (mistakes === 0) { markLearned(pick.k); awardLineBonus(); run++; setBestCombo(run); play('win'); confetti(24); glowBoard(); } else run = 0;
    const s = summarize(before, takeSnapshot(), tally, getProgress().xp);
    document.getElementById('msg')?.insertAdjacentHTML('beforeend', `<div class="stat">+${s.xp} XP · ${run} clean in a row · ${s.goal.today >= s.goal.target ? 'daily goal done' : `${s.goal.today}/${s.goal.target} today`}</div>`);
    if (hasMilestone(s)) celebrate(s);
    app.querySelectorAll<HTMLElement>('#hint, #ask, .controls .more').forEach(el => { el.hidden = true; el.removeAttribute('open'); }); // room for Next and Stop
    const plan = btn('plan');
    if (v.plan?.steps.length) { plan.hidden = false; plan.onclick = () => void openPlan(o, v); }
    if (!(await autoNext(my, mistakes === 0))) break;
  }
  if (my === token) goTo('#/');
}

function route() {
  document.querySelector('.mv-overlay')?.remove();
  trackEntry();
  token++;
  const [, a, b, c, d, e] = location.hash.split('/');
  const o = b ? findOpening(b) : undefined; const v = o && c ? findVariation(o, c) : undefined;
  if (a === 'o' && o) openingPage(o);
  else if (a === 'learn' && o && v) goTo(href('practice', o.id, v.id)); // Learn was removed; old links open Practice
  else if (a === 'practice' && o && v) void practice(o, v, d && Number(d) > 0 && Number(d) < v.moves.length ? Number(d) : undefined);
  else if (a === 'games') gamesPage();
  else if (a === 'fix' && o && v && d) fixPage(o, v, Number(d), decodeURIComponent(e ?? ''));
  else if (a === 'fixit' && b) void fixDrillOne(decodeURIComponent(b));
  else if (a === 'drill') void drill();
  else if (a === 'flow') void flow();
  else if (a === 'mistakes') mistakesPage();
  else if (a === 'ask') askPage();
  else if (a === 'settings') settingsPage();
  else home();
  window.scrollTo(0, 0);
}
// iOS may evict site storage for rarely used apps; ask for durable storage so progress survives (best effort, a no-op where unsupported)
void navigator.storage?.persist?.().catch(() => {});
await loadProgress();
await loadNotes();
startNoteCycle();
window.addEventListener('hashchange', route);
installNavLinks(route);
const autoplayId = new URLSearchParams(location.search).get('autoplay'); // video rendering: see video/README.md
if (autoplayId) void import('./autoplay.ts').then(m => m.runAutoplay(autoplayId));
else route();
if (hasToken()) void runSync(true).then(() => { if (!location.hash.slice(2)) route(); });
