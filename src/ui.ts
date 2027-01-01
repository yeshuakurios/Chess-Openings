import { soundButton } from './sound.ts';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export const winPct = (pawns: number) => 50 + 50 * (2 / (1 + Math.exp(-0.368 * pawns)) - 1);
export function setEval(pawns: number) {
  $('eval-fill').style.width = `${winPct(pawns).toFixed(1)}%`;
  $('eval-label').textContent = pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}
export function setProgress(frac: number) { $('bar-fill').style.width = `${Math.round(frac * 100)}%`; }
/** The card shows the headline only; tapping it opens the rest over the board, so the board never moves. */
export function setMessage(html: string, done = false) {
  const el = $('msg'); el.innerHTML = html; el.classList.toggle('done', done);
  el.classList.remove('open'); // A headline is a leading bold sentence or title; a bold move followed by its lesson stays in full. Video rendering keeps the whole card.
  el.classList.toggle('has-head', !document.body.classList.contains('autoplay') && /^<b>[^<]*(\.<\/b>|<\/b>(<br>|<div|$))/.test(html));
}
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Shared play screen shell: header, progress, message card, eval bar, board, controls.
 * `menu`, when given, turns the title into a tappable mode switcher (Learn/Practice/…) for this line. */
export interface LinePick { label: string; href: string; active?: boolean; moves: string; mark?: 'green' | 'gold' }
export function screenShell(title: string, subtitle: string, controls: string, menu?: { label: string; href: string; active?: boolean; stat?: string }[], lines?: LinePick[]): string {
  const cur = lines?.findIndex(l => l.active) ?? -1;
  const picker = lines && lines.length > 1
    ? `<button class="linebtn" id="linebtn" type="button" aria-haspopup="true" aria-expanded="false">#${cur + 1}<svg class="chev" viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><path d="M5 7l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
       <div class="linemenu" id="linemenu" hidden role="menu">${lines.map((l, i) => `<a href="${l.href}" class="lineitem${l.active ? ' on' : ''}" role="menuitem"><i>${i + 1}</i><span><b>${esc(l.label)}${l.mark ? `<span class="check ${l.mark}" aria-label="${l.mark === 'gold' ? 'Mastered' : 'Completed'}">✓</span>` : ''}</b><small>${esc(l.moves)}</small></span></a>`).join('')}</div>`
    : '';
  const titleHtml = menu && menu.length
    ? `<button class="modebtn" id="modebtn" type="button" aria-haspopup="true" aria-expanded="false">${esc(title)}<svg class="chev" viewBox="0 0 20 20" width="12" height="12" aria-hidden="true"><path d="M5 7l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
       <div class="modemenu" id="modemenu" hidden role="menu">${menu.map(m => `<a href="${m.href}" class="modeitem${m.active ? ' on' : ''}" role="menuitem"><span>${esc(m.label)}</span>${m.stat ? `<b>${esc(m.stat)}</b>` : ''}</a>`).join('')}</div>`
    : `<b>${esc(title)}</b>`;
  return `
  <header class="top"><a class="back" href="#/" id="back" data-goback aria-label="Back">←</a>
    <div class="title">${titleHtml}<span>${esc(subtitle)}</span></div><span class="combo" id="combo" hidden aria-label="Moves in a row"></span>${picker}${soundButton()}</header>
  <div class="bar"><div id="bar-fill"></div></div>
  <div class="msgbox"><div class="msg" id="msg" role="status" aria-live="polite" tabindex="0"></div></div>
  <div class="eval"><div id="eval-fill"></div><span id="eval-label">0.2</span></div>
  <div class="board-wrap"><div id="board" class="cg-wrap" aria-label="Chess board"></div></div>
  <nav class="controls">${controls}</nav>`;
}

// One delegated listener handles every screenShell's mode menu, however often the shell is replaced.
// Guarded: some test scripts import this module under Node, with no document.
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  const t = e.target as HTMLElement;
  const msg = document.getElementById('msg');
  if (msg) msg.classList.toggle('open', !!t.closest('#msg') && !msg.classList.contains('open'));
  for (const [b, m] of [['modebtn', 'modemenu'], ['linebtn', 'linemenu']]) {
    const btn = t.closest<HTMLButtonElement>(`#${b}`), menu = document.getElementById(m);
    if (!menu) continue;
    if (btn) { const open = menu.hidden; menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); }
    else if (!menu.hidden && !t.closest(`#${m}`)) { menu.hidden = true; document.getElementById(b)?.setAttribute('aria-expanded', 'false'); }
  }
});
