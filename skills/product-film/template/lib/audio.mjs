// Soundtrack: music (synthesized on the film's beat grid, or a file from any provider),
// UI sound effects placed from the timeline, optional voice-over files, ducking, and
// loudness normalization. Pure Node + ffmpeg; no samples or licences needed by default.
import fs from 'node:fs';
import path from 'node:path';
import { decodeAudio, ffmpeg } from './tools.mjs';

const SR = 48000;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

class Bus {
  constructor(seconds) { this.n = Math.ceil(seconds * SR); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); }
  add(mono, at, gain = 1, pan = 0) {
    const start = Math.round(at * SR);
    const gl = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2 * gain;
    const gr = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2 * gain;
    for (let i = 0; i < mono.length; i++) {
      const k = start + i;
      if (k < 0) continue;
      if (k >= this.n) break;
      this.l[k] += mono[i] * gl;
      this.r[k] += mono[i] * gr;
    }
  }
  addStereo(inter, at, gain = 1) {
    const start = Math.round(at * SR);
    for (let i = 0; i < inter.length / 2; i++) {
      const k = start + i;
      if (k < 0) continue;
      if (k >= this.n) break;
      this.l[k] += inter[2 * i] * gain;
      this.r[k] += inter[2 * i + 1] * gain;
    }
  }
}

// One-pole filters, enough for soft synthesis.
function lowpass(x, cutoff) {
  const a = 1 - Math.exp(-2 * Math.PI * cutoff / SR);
  const y = new Float32Array(x.length);
  let v = 0;
  for (let i = 0; i < x.length; i++) { v += a * (x[i] - v); y[i] = v; }
  return y;
}
function highpass(x, cutoff) {
  const lp = lowpass(x, cutoff);
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] - lp[i];
  return y;
}
function rms(x) { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); }
function normalize(x, db = -18) { const g = 10 ** (db / 20) / (rms(x) || 1); return x.map((v) => v * g); }
function buf(seconds, fn) { const n = Math.round(seconds * SR); const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = fn(i / SR, i); return y; }
function adsr(t, len, a, d, s, r) {
  if (t < a) return t / a;
  if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
  if (t < len - r) return s;
  return Math.max(0, s * (len - t) / r);
}

// ------------------------------------------------------------------ instruments
const pad = (f, len) => buf(len, (t) => {
  let v = 0;
  for (const [det, amp] of [[-0.06, 0.5], [0, 0.7], [0.07, 0.5]]) {
    const ff = f * 2 ** (det / 12);
    v += amp * (Math.sin(2 * Math.PI * ff * t) + 0.18 * Math.sin(4 * Math.PI * ff * t) + 0.06 * Math.sin(6 * Math.PI * ff * t));
  }
  return v * (1 + 0.08 * Math.sin(2 * Math.PI * 0.23 * t + f)) * adsr(t, len, 0.9, 0.6, 0.8, 1.2);
});
const pluck = (f, len = 0.9) => buf(len, (t) => (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(8 * Math.PI * f * t) * Math.exp(-t * 30)) * Math.exp(-t * 6.5) * Math.min(1, t * 400));
const bass = (f, len) => buf(len, (t) => (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(4 * Math.PI * f * t)) * adsr(t, len, 0.01, 0.15, 0.7, 0.12));
function kick() { let ph = 0; return buf(0.5, (t) => { ph += 2 * Math.PI * (48 + 90 * Math.exp(-t * 28)) / SR; return Math.sin(ph) * Math.exp(-t * 9) * Math.min(1, t * 800); }); }
function noise(seconds, seed) { const r = rng(seed); return buf(seconds, () => r() * 2 - 1); }
function hat() { const n = highpass(noise(0.08, 3), 7000); return n.map((v, i) => v * Math.exp(-(i / SR) * 70)); }
function rim() { const n = highpass(noise(0.18, 5), 1800); return n.map((v, i) => { const t = i / SR; return 0.6 * Math.sin(2 * Math.PI * 820 * t) * Math.exp(-t * 45) + 0.5 * v * Math.exp(-t * 35); }); }

// ------------------------------------------------------------------ UI sound effects
function effects() {
  const click = buf(0.06, (t) => Math.sin(2 * Math.PI * 2300 * t) * Math.exp(-t * 120));
  const hiss = highpass(noise(0.06, 9), 3000).map((v, i) => v * Math.exp(-(i / SR) * 120));
  let ph = 0;
  const pop = buf(0.16, (t) => { ph += 2 * Math.PI * (620 + 380 * Math.min(1, t * 25)) / SR; return Math.sin(ph) * Math.exp(-t * 30) * Math.min(1, t * 600); });
  const tick = buf(0.12, (t) => Math.sin(2 * Math.PI * hz(86) * t) * Math.exp(-t * 40));
  const chime = buf(1.0, (t) => [[81, 0.6], [88, 0.3], [93, 0.12]].reduce((v, [n, a]) => v + a * Math.sin(2 * Math.PI * hz(n) * t), 0) * Math.exp(-t * 5) * Math.min(1, t * 300));
  const whooshRaw = lowpass(highpass(noise(0.7, 11), 300), 3500);
  const whoosh = whooshRaw.map((v, i) => v * Math.sin(Math.PI * (i / whooshRaw.length)) ** 2);
  const swellRaw = lowpass(noise(2.4, 13), 1800);
  const swell = swellRaw.map((v, i) => { const t = i / SR; return v * (t / 2.4) ** 2 * Math.exp(-Math.max(0, t - 2.2) * 30); });
  const set = { click: click.map((v, i) => 0.6 * v + 0.4 * (hiss[i] || 0)), pop, tick, chime, whoosh, swell };
  for (const k of Object.keys(set)) set[k] = normalize(set[k]);
  return set;
}
const LEAD = { whoosh: 0.25, swell: 2.2 }; // whooshes peak mid-motion; swells land on the event

// ------------------------------------------------------------------ music
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [45, 52, 57, 59, 61]];

function synthMusic(film, bus) {
  const beat = 60 / film.bpm;
  const bar = 4 * beat;
  const sceneAt = (t) => film.scenes.find((s) => t >= s.start && t < s.end) || film.scenes[film.scenes.length - 1];
  const K = kick(); const HAT = hat(); const RIM = rim();
  const lastScene = film.scenes[film.scenes.length - 1];
  for (let b = 0; b * bar < film.duration; b++) {
    const start = b * bar;
    const scene = sceneAt(start);
    const type = scene?.type || 'screen';
    const isEnd = type === 'end';
    const chord = isEnd ? CHORDS[0] : CHORDS[b % 4];
    const len = isEnd ? film.duration - start + 0.2 : bar + 1.4;
    const padGain = { title: 0.05, statement: 0.045, screen: 0.045, cards: 0.055, end: 0.06 }[type] ?? 0.045;
    chord.forEach((n, i) => bus.add(pad(hz(n + 12), len), start, padGain, (i - 2) * 0.25));
    const groove = type === 'screen' || type === 'statement';
    if (groove) {
      const root = hz(chord[0] - 12);
      [[0, 1.5], [1.5, 0.5], [2, 1.5], [3.5, 0.5]].forEach(([o, d], k) => bus.add(bass(root, d * beat), start + o * beat, k % 2 ? 0.1 : 0.16));
      for (let q = 0; q < 4; q++) {
        const t0 = start + q * beat;
        if (q % 2 === 0) bus.add(K, t0, 0.42);
        else bus.add(RIM, t0, 0.07, 0.15);
        bus.add(HAT, t0, 0.03, -0.3);
        bus.add(HAT, t0 + beat / 2, 0.05, -0.3);
      }
    }
    if (type === 'screen' && scene.lift !== false && b % 2 === 1 || type === 'cards') {
      [0, 2, 3, 4, 2, 3, 1, 4].forEach((idx, step) => bus.add(pluck(hz(chord[idx] + 24)), start + step * beat / 2, 0.045, step % 2 ? 0.4 : -0.4));
    }
  }
  if (lastScene) {
    bus.add(K, lastScene.start, 0.4);
    CHORDS[0].forEach((n, i) => bus.add(pluck(hz(n + 24), 2.5), lastScene.start + i * 0.03, 0.05, (i - 2) * 0.3));
  }
}

async function fileMusic(film, bus, cfg, root) {
  const data = await decodeAudio(path.resolve(root, cfg.file), SR);
  // offset > 0 skips into the track; offset < 0 delays its start.
  const offset = cfg.offset || 0;
  const skip = Math.round(Math.max(0, offset) * SR) * 2;
  bus.addStereo(data.subarray(skip), Math.max(0, -offset), cfg.gain ?? 0.8);
}

// ------------------------------------------------------------------ mix
export async function buildSoundtrack(film, { root = '.', out = 'build/mix.wav' } = {}) {
  const cfg = film.audio || {};
  const music = new Bus(film.duration + 0.5);
  const fx = new Bus(film.duration + 0.5);
  const voice = new Bus(film.duration + 0.5);
  const provider = cfg.music?.provider || (cfg.music === false ? 'none' : 'synth');
  if (provider === 'synth') synthMusic(film, music);
  else if (provider === 'file') await fileMusic(film, music, cfg.music, root);

  const SFX = effects();
  const r = rng(7);
  for (const e of film.sfx) {
    if (!SFX[e.name]) continue;
    fx.add(SFX[e.name], e.t - (LEAD[e.name] || 0), e.gain * 0.9, (r() - 0.5) * 0.4);
  }
  for (const v of film.voice || []) {
    const data = await decodeAudio(path.resolve(root, v.file), SR);
    voice.addStereo(data, v.t, v.gain ?? 1);
  }

  // Fade music in and out.
  const fadeIn = Math.round(1.5 * SR);
  const end = Math.round(film.duration * SR);
  const fadeOut = Math.round(2.4 * SR);
  for (let i = 0; i < music.n; i++) {
    let g = 1;
    if (i < fadeIn) g *= i / fadeIn;
    if (i > end - fadeOut) g *= Math.max(0, (end - i) / fadeOut) ** 1.5;
    music.l[i] *= g; music.r[i] *= g;
  }

  // Ducking: music dips under effects, and further under voice-over.
  const envelope = (bus, attack, release) => {
    const env = new Float32Array(bus.n);
    const a = Math.exp(-1 / (attack * SR)); const rel = Math.exp(-1 / (release * SR));
    let v = 0;
    for (let i = 0; i < bus.n; i++) {
      const x = Math.max(Math.abs(bus.l[i]), Math.abs(bus.r[i]));
      v = x > v ? a * v + (1 - a) * x : rel * v + (1 - rel) * x;
      env[i] = v;
    }
    let peak = 0; for (const e of env) peak = Math.max(peak, e);
    return env.map((e) => (peak ? Math.min(1, e / peak * 3) : 0));
  };
  const fxEnv = envelope(fx, 0.004, 0.16);
  const voEnv = film.voice?.length ? envelope(voice, 0.02, 0.4) : null;
  const L = new Float32Array(music.n);
  const R = new Float32Array(music.n);
  for (let i = 0; i < music.n; i++) {
    let duck = 1 - 0.35 * fxEnv[i];
    if (voEnv) duck *= 1 - 0.55 * voEnv[i];
    L[i] = Math.tanh((music.l[i] * duck + fx.l[i] + voice.l[i]) * 1.2) / 1.2;
    R[i] = Math.tanh((music.r[i] * duck + fx.r[i] + voice.r[i]) * 1.2) / 1.2;
  }

  // Write 16-bit WAV, then loudness-normalize with ffmpeg.
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const raw = out.replace(/\.wav$/, '-raw.wav');
  const n = Math.round((film.duration + 0.2) * SR);
  const data = Buffer.alloc(44 + n * 4);
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 4, 4); data.write('WAVE', 8); data.write('fmt ', 12);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22); data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] || 0)) * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] || 0)) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(raw, data);
  const lufs = cfg.lufs ?? -16;
  await ffmpeg(['-y', '-i', raw, '-af', `loudnorm=I=${lufs}:TP=-1.5:LRA=11`, '-ar', String(SR), out]);
  fs.rmSync(raw);
  return { file: out, lufs, provider };
}
