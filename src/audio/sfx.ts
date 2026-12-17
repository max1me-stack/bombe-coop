/**
 * Sound effects, synthesised with the Web Audio API: no sound files, so nothing to license.
 * Each sound is played only when a part actually moves (the views call these on a state change
 * or on a lever throw), never on a mere hover or a refused click.
 */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
/** Read position in the noise buffer, moved on each burst so two clicks never sound identical. */
let cursor = 0;

let blast: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    // Prepare the blast now (first click), so nothing has to be computed when the bomb goes off.
    blast = blastBuffer(ctx);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Two seconds of white noise, shared by every sound (fixed pattern: no game randomness involved). */
function noiseBuffer(a: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = noise.getChannelData(0);
  let s = 22222;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (s / 0x7fffffff) * 2 - 1;
  }
  return noise;
}

function out(a: AudioContext, gain: number): GainNode {
  const g = a.createGain();
  g.gain.value = gain;
  g.connect(a.destination);
  return g;
}

/** Filtered noise burst: the body of every mechanical click. */
function burst(a: AudioContext, at: number, opts: { freq: number; q: number; dur: number; gain: number; type?: BiquadFilterType }) {
  const src = a.createBufferSource();
  src.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter();
  f.type = opts.type ?? "bandpass";
  f.frequency.value = opts.freq;
  f.Q.value = opts.q;
  const g = a.createGain();
  g.gain.setValueAtTime(opts.gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + opts.dur);
  src.connect(f).connect(g).connect(out(a, 1));
  cursor = (cursor + 0.373) % 1.5;
  src.start(at, cursor, opts.dur + 0.02);
}

/** Short decaying tone: the "ring" of a metal part or the thump of a heavy one. */
function tone(a: AudioContext, at: number, opts: { freq: number; to?: number; dur: number; gain: number; type?: OscillatorType }) {
  const o = a.createOscillator();
  o.type = opts.type ?? "sine";
  o.frequency.setValueAtTime(opts.freq, at);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + opts.dur);
  const g = a.createGain();
  g.gain.setValueAtTime(opts.gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + opts.dur);
  o.connect(g).connect(out(a, 1));
  o.start(at);
  o.stop(at + opts.dur + 0.02);
}

function tick(a: AudioContext, at: number, gain = 0.35) {
  burst(a, at, { freq: 3200, q: 6, dur: 0.012, gain });
  tone(a, at, { freq: 1900, dur: 0.02, gain: gain * 0.15, type: "triangle" });
}

/**
 * Rotary dial: a quick ratchet while the finger pulls the wheel round (`steps` notches over
 * `outS` seconds), then the slower governor-regulated roll back with one click per notch.
 */
export function playDial(steps: number, outS: number, backS: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  for (let i = 0; i < steps; i++) tick(a, t + (outS * (i + 0.5)) / steps, 0.18);
  const back = t + outS;
  // Governor whirr under the return clicks.
  burst(a, back, { freq: 600, q: 2, dur: backS, gain: 0.05, type: "lowpass" });
  for (let i = 0; i < steps; i++) tick(a, back + (backS * (i + 0.6)) / steps, 0.4);
  tick(a, back + backS, 0.25);
}

/** Handset lifted from or dropped onto its forks. */
export function playHandset(lifted: boolean) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  if (lifted) {
    burst(a, t, { freq: 1400, q: 3, dur: 0.05, gain: 0.25 });
    tick(a, t + 0.03, 0.3); // hook switch springs up
  } else {
    tone(a, t, { freq: 140, to: 80, dur: 0.12, gain: 0.5 });
    burst(a, t, { freq: 900, q: 1.5, dur: 0.09, gain: 0.45 });
    tick(a, t + 0.015, 0.35); // hook switch pressed down
  }
}

/** Jack plug pushed into a socket (true) or pulled out (false). */
export function playPlug(inserted: boolean) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  if (inserted) {
    burst(a, t, { freq: 2400, q: 4, dur: 0.03, gain: 0.35 });
    burst(a, t + 0.035, { freq: 1500, q: 5, dur: 0.05, gain: 0.45 });
    tone(a, t + 0.035, { freq: 2300, dur: 0.06, gain: 0.05, type: "triangle" });
  } else {
    burst(a, t, { freq: 1800, q: 5, dur: 0.04, gain: 0.35 });
    tone(a, t, { freq: 420, to: 260, dur: 0.05, gain: 0.12 });
  }
}

/** Cord picked up: rubber and cable rubbing. */
export function playCordRustle() {
  const a = audio();
  if (!a) return;
  burst(a, a.currentTime + 0.01, { freq: 2500, q: 0.8, dur: 0.14, gain: 0.08 });
}

/** Toggle snapping over centre: small breaker. */
export function playToggle() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 2600, q: 5, dur: 0.02, gain: 0.5 });
  tone(a, t, { freq: 180, to: 110, dur: 0.05, gain: 0.25 });
}

/** Heavy spring lever thrown (ÉTABLIR, ARMER): spring creak then a solid clack. */
export function playLever() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 4200, q: 8, dur: 0.08, gain: 0.04 });
  burst(a, t + 0.07, { freq: 1200, q: 2, dur: 0.07, gain: 0.6 });
  tone(a, t + 0.07, { freq: 120, to: 70, dur: 0.1, gain: 0.45 });
  tick(a, t + 0.18, 0.2); // bounces back
}

/** 5 s of lightly smoothed noise (rounder, less hiss) for the blast's rumble. */
function blastBuffer(a: AudioContext): AudioBuffer {
  const len = Math.floor(a.sampleRate * 5);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let s = 987654;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    lp += ((s / 0x7fffffff) * 2 - 1 - lp) * 0.5;
    d[i] = lp * 1.6;
  }
  return buf;
}

/** The bomb going off: sharp crack, deep boom, rumble and falling debris. */
export function playExplosion() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  // Crack.
  burst(a, t, { freq: 3000, q: 0.7, dur: 0.2, gain: 1.6, type: "highpass" });
  // Boom and rumble: its own 5 s of noise (no loop, so nothing audibly repeats), through a lowpass
  // that closes as the blast fades.
  const src = a.createBufferSource();
  src.buffer = blast ?? blastBuffer(a);
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.setValueAtTime(3000, t);
  f.frequency.exponentialRampToValueAtTime(350, t + 1);
  f.frequency.exponentialRampToValueAtTime(80, t + 4.5);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(3, t + 0.02);
  // One smooth decay: no second swell that could read as a repeat.
  g.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);
  // Compressor then makeup gain: loud without clipping.
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 8;
  src.connect(f).connect(g).connect(comp).connect(out(a, 2.2));
  src.start(t);
  src.stop(t + 5);
  tone(a, t, { freq: 75, to: 26, dur: 2.5, gain: 1.4 });
  // No debris clicks: repeated discrete hits after the blast were heard as an echo.
}

/** Rubber stamp hitting paper on a desk: dull thump, a little slap. */
export function playStamp() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 900, q: 1.2, dur: 0.06, gain: 0.5, type: "lowpass" });
  tone(a, t, { freq: 140, to: 60, dur: 0.12, gain: 0.55 });
}

/** A sheet of paper sliding out of a slot. */
export function playPaper() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 5000, q: 0.7, dur: 0.35, gain: 0.05 });
}

/** Side cutters through a cloth-covered copper wire: crisp snip and a metallic click. */
export function playCut() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 6500, q: 3, dur: 0.03, gain: 0.35 });
  burst(a, t + 0.012, { freq: 2200, q: 6, dur: 0.025, gain: 0.45 });
  tick(a, t + 0.03, 0.25);
}

/** Relay armature closing or opening: sharp clack with a short ring. */
export function playRelay(delay = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01 + delay;
  burst(a, t, { freq: 3200, q: 4, dur: 0.018, gain: 0.4 });
  tone(a, t, { freq: 900, to: 700, dur: 0.05, gain: 0.08, type: "square" });
}

/** Radio call: a burst of static, then two short beeps. */
export function playRadioCall() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 1800, q: 0.6, dur: 0.6, gain: 0.25 });
  tone(a, t + 0.5, { freq: 1250, dur: 0.16, gain: 0.12, type: "square" });
  tone(a, t + 0.75, { freq: 1250, dur: 0.16, gain: 0.12, type: "square" });
}

/** Bakelite key going down. */
export function playKey() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 2200, q: 3, dur: 0.025, gain: 0.35 });
  tone(a, t, { freq: 320, to: 200, dur: 0.05, gain: 0.12 });
}

/** One Geiger-counter click. */
export function playGeiger() {
  const a = audio();
  if (!a) return;
  burst(a, a.currentTime + 0.005, { freq: 4200, q: 2, dur: 0.008, gain: 0.3, type: "highpass" });
}

/** Absorber bar sliding into its sleeve, then latching. */
export function playBarInsert() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  burst(a, t, { freq: 900, q: 1.2, dur: 0.35, gain: 0.18 });
  burst(a, t + 0.36, { freq: 2600, q: 5, dur: 0.03, gain: 0.4 });
  tone(a, t + 0.36, { freq: 520, to: 380, dur: 0.12, gain: 0.1, type: "triangle" });
}

/** Hanging lamp on a bad contact: mains hum and crackles for `len` seconds. */
export function playLampBuzz(len: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.01;
  const o = a.createOscillator();
  o.type = "sawtooth";
  o.frequency.value = 100;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 600;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
  g.gain.setValueAtTime(0.05, t + len - 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f).connect(g).connect(out(a, 1));
  o.start(t);
  o.stop(t + len + 0.02);
  for (let k = 0; k < 6; k++) burst(a, t + (len * k) / 6 + 0.02 * (k % 2), { freq: 3000, q: 1, dur: 0.02, gain: 0.12, type: "highpass" });
}
