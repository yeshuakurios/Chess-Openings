// Tiny synthesised sounds (WebAudio, no files). Nothing here touches the browser at import time: tests run under Node.
export type Cue = 'right' | 'wrong' | 'mark' | 'win' | 'tap';
const KEY = 'sound-off';
let ctx: AudioContext | undefined;

export function isMuted(): boolean { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }
export function setMuted(m: boolean) { try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* storage unavailable */ } }

/** Pitch climbs one semitone per move in a row, up to an octave. */
export const comboPitch = (combo: number) => 440 * 2 ** (Math.min(12, Math.max(0, combo - 1)) / 12);

function tone(freq: number, at: number, len: number, type: OscillatorType, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}

export function play(cue: Cue, combo = 0) {
  if (!ctx || isMuted() || ctx.state !== 'running') return;
  if (cue === 'right') { const f = comboPitch(combo); tone(f, 0, 0.12, 'triangle', 0.18); tone(f * 1.5, 0.05, 0.14, 'sine', 0.12); }
  else if (cue === 'wrong') { tone(150, 0, 0.22, 'sawtooth', 0.12); tone(110, 0.08, 0.22, 'sawtooth', 0.1); }
  else if (cue === 'mark') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.06, 0.18, 'square', 0.07));
  else if (cue === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle', 0.16));
  else tone(660, 0, 0.06, 'sine', 0.08);
}

const ICON_ON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
export const soundButton = () => {
  const off = isMuted();
  return `<button class="snd" type="button" data-sound aria-pressed="${!off}" aria-label="Sound ${off ? 'off' : 'on'}">${off ? ICON_OFF : ICON_ON}</button>`;
};

if (typeof document !== 'undefined') {
  // iOS only starts audio from inside a tap; capture so the board cannot swallow it.
  const unlock = () => {
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'ambient'; // do not stop the owner's music
      ctx ??= new AudioContext();
      if (ctx.state !== 'running') void ctx.resume();
    } catch { /* no audio: play silently */ }
  };
  for (const e of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(e, unlock, true);
  document.addEventListener('click', e => {
    const b = (e.target as Element).closest?.('[data-sound]');
    if (!b) return;
    setMuted(!isMuted()); b.outerHTML = soundButton(); play('tap');
  });
}
