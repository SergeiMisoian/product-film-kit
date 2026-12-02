#!/usr/bin/env node
// product-film-kit CLI. Run from the film folder.
//
//   node film.mjs init <dir>      copy this kit into a new film folder
//   node film.mjs doctor          check Node, Chrome, ffmpeg and dependencies
//   node film.mjs login <url>     open Chrome so the person signs in; saves build/session.json
//   node film.mjs check           lint the storyboard and make build/contact-sheet.png
//   node film.mjs stills 3,12.5   render single frames to build/stills/
//   node film.mjs render          draft: 1080p30 with sound -> build/film-draft.mp4
//   node film.mjs render --final  final: 4K-supersampled 60 fps -> 1080p, 4K, share, poster, captions
//   node film.mjs audio           rebuild build/mix.wav only
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import url from 'node:url';
import { execFileSync } from 'node:child_process';

const KIT = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.cwd();
const BUILD = path.join(ROOT, 'build');
const [cmd = 'help', ...rest] = process.argv.slice(2);
const flag = (name) => rest.includes(`--${name}`);

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (fallback !== undefined) return fallback; throw new Error(`${file}: ${e.message}`); }
}

function writeFilmData() {
  const storyboard = readJSON(path.join(ROOT, 'storyboard.json'));
  const { shots = {}, boxes = {} } = readJSON(path.join(ROOT, 'shots', 'shots.json'), {});
  fs.mkdirSync(BUILD, { recursive: true });
  fs.writeFileSync(path.join(BUILD, 'film-data.js'),
    `window.STORYBOARD = ${JSON.stringify(storyboard)};\nwindow.SHOTS = ${JSON.stringify(shots)};\nwindow.BOXES = ${JSON.stringify(boxes)};\n`);
  return storyboard;
}

async function openFilm(scale = 1) {
  writeFilmData();
  const { launchBrowser } = await import('./lib/tools.mjs');
  const browser = await launchBrowser();
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  try {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${url.pathToFileURL(path.join(ROOT, 'film.html')).href}?render=1`);
    if (errors.length) throw new Error(`film.html failed: ${errors.join('; ')}`);
    await page.waitForFunction(() => window.FILM, null, { timeout: 15000 });
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => null))));
    const film = await page.evaluate(() => ({ ...window.FILM, lint: undefined }));
    return { browser, page, film };
  } catch (e) {
    await browser.close();
    throw e;
  }
}

async function frame(page, t, file, type = 'jpeg') {
  await page.evaluate((time) => window.seek(time), t);
  await page.screenshot({ path: file, type, ...(type === 'jpeg' ? { quality: 94 } : {}) });
}

function printLint(issues, film) {
  if (!issues.length) { console.log('✓ No storyboard problems found.'); return; }
  console.log(`\n${issues.length} thing(s) to fix:`);
  for (const i of issues) {
    const scene = film.scenes[i.scene];
    const where = scene ? `scene ${i.scene + 1} (${scene.type}${scene.headline ? `: "${scene.headline.slice(0, 40)}"` : ''})` : 'storyboard';
    console.log(`  - ${where}${i.time != null ? ` at ${i.time}s` : ''}: ${i.message}`);
  }
}

async function contactSheet(page, film, browser, step = 1.5) {
  const dir = path.join(BUILD, 'sheet');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const items = [];
  for (let t = 0, i = 0; t < film.duration; t += step, i++) {
    const name = `${String(i).padStart(3, '0')}.jpg`;
    await frame(page, t, path.join(dir, name));
    items.push(`<figure><img src="${name}"><figcaption>${t.toFixed(1)} s</figcaption></figure>`);
  }
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:16px;background:#fff;font:14px system-ui;display:grid;grid-template-columns:repeat(6,1fr);gap:10px}
    figure{margin:0}img{width:100%;display:block;border:1px solid #ddd}figcaption{color:#555;margin-top:3px}</style>${items.join('')}`);
  const sheetPage = await (await browser.newContext({ viewport: { width: 2880, height: 1000 } })).newPage();
  await sheetPage.goto(url.pathToFileURL(path.join(dir, 'index.html')).href);
  await sheetPage.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
  await sheetPage.screenshot({ path: path.join(BUILD, 'contact-sheet.png'), fullPage: true });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`✓ Contact sheet: build/contact-sheet.png (one frame every ${step} s)`);
}

async function renderFrames(page, film, fps, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const total = Math.ceil(film.duration * fps);
  const started = Date.now();
  for (let i = 0; i < total; i++) {
    await frame(page, i / fps, path.join(dir, `${String(i).padStart(5, '0')}.jpg`));
    if (i % 600 === 0) console.log(`  frame ${i}/${total}`);
  }
  console.log(`✓ ${total} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

async function encode({ fps, dir, out, scale = '1920:1080', crf = 17, outFps = null }) {
  const { ffmpeg } = await import('./lib/tools.mjs');
  await ffmpeg([
    '-y', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-i', path.join(BUILD, 'mix.wav'),
    ...(outFps ? ['-r', String(outFps)] : []),
    '-vf', `scale=${scale}:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p`,
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-profile:v', 'high', '-x264-params', 'aq-mode=3',
    '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-shortest', out,
  ]);
  console.log(`✓ ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
}

function srt(film) {
  const ts = (s) => {
    const ms = Math.max(0, Math.round(s * 1000));
    const p = (n, w = 2) => String(n).padStart(w, '0');
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  return film.scenes.filter((s) => s.headline).map((s, i) =>
    `${i + 1}\n${ts(s.start + 0.3)} --> ${ts(s.end - 0.4)}\n${s.headline}${s.sub ? `\n${s.sub}` : ''}\n`).join('\n');
}

async function audio(film) {
  const { buildSoundtrack } = await import('./lib/audio.mjs');
  const result = await buildSoundtrack(film, { root: ROOT, out: path.join(BUILD, 'mix.wav') });
  console.log(`✓ Sound: build/mix.wav (${result.provider} music, normalized to ${result.lufs} LUFS)`);
}

// ------------------------------------------------------------------ commands
const commands = {
  async init() {
    const target = path.resolve(rest[0] || 'film');
    if (fs.existsSync(path.join(target, 'film.mjs'))) throw new Error(`${target} already has a film; edit it there.`);
    fs.mkdirSync(target, { recursive: true });
    for (const item of ['film.mjs', 'film.html', 'package.json', 'engine', 'lib', '.gitignore']) {
      fs.cpSync(path.join(KIT, item), path.join(target, item), { recursive: true });
    }
    for (const item of ['storyboard.json', 'capture.mjs']) {
      if (!fs.existsSync(path.join(target, item))) fs.copyFileSync(path.join(KIT, item), path.join(target, item));
    }
    console.log(`✓ Film folder ready: ${target}\n  Next: cd "${target}" && npm install && node film.mjs doctor`);
  },

  async login() {
    const target = rest[0];
    if (!target) throw new Error('Usage: node film.mjs login <url>');
    const file = path.join(BUILD, 'session.json');
    fs.mkdirSync(BUILD, { recursive: true });
    const { launchBrowser } = await import('./lib/tools.mjs');
    const browser = await launchBrowser({ headless: false });
    const ctx = await browser.newContext({ viewport: null });
    const page = await ctx.newPage();
    await page.goto(target);
    console.log('A Chrome window is open. Sign in there (a demo or test account), then close the window.');
    let open = true;
    page.on('close', () => { open = false; });
    browser.on('disconnected', () => { open = false; });
    // Save the session every second while the window is open; the last save wins.
    while (open) {
      await ctx.storageState({ path: file }).catch(() => {});
      await new Promise((r) => setTimeout(r, 1000));
    }
    await browser.close().catch(() => {});
    console.log(`✓ Session saved to ${file} (stays on this computer; build/ is ignored by git).`);
  },

  async doctor() {
    const ok = (good, label, hint = '') => console.log(`${good ? '✓' : '✗'} ${label}${!good && hint ? `\n    → ${hint}` : ''}`);
    const major = +process.versions.node.split('.')[0];
    ok(major >= 18, `Node ${process.versions.node}`, 'Install Node 18 or newer (nodejs.org).');
    const hasDeps = fs.existsSync(path.join(ROOT, 'node_modules', 'playwright-core'));
    ok(hasDeps, 'npm dependencies', 'Run `npm install` in the film folder.');
    if (!hasDeps) return;
    const { chromePath, ffmpegPath } = await import('./lib/tools.mjs');
    const chrome = chromePath();
    ok(!!chrome, `Chrome: ${chrome || 'not found'}`, 'Install Google Chrome, or set CHROME_PATH to Chrome/Chromium/Edge.');
    const ff = await ffmpegPath();
    let x264 = false;
    if (ff) { try { x264 = execFileSync(ff, ['-hide_banner', '-encoders']).toString().includes('libx264'); } catch { /* ignore */ } }
    ok(!!ff && x264, `ffmpeg with libx264: ${ff || 'not found'}`, 'Run `npm install` (ffmpeg-static) or set FFMPEG_PATH.');
    try {
      const free = fs.statfsSync(ROOT);
      const gb = (free.bavail * free.bsize) / 1e9;
      const sb = readJSON(path.join(ROOT, 'storyboard.json'), { scenes: [] });
      const minutes = (sb.scenes || []).reduce((sum, sc) => sum + (sc.beats || 12), 0) * (60 / (sb.bpm || 100)) / 60;
      const need = Math.max(1, minutes * 2.5 + 0.5);
      ok(gb > need, `${gb.toFixed(0)} GB free disk (a final render of the current storyboard needs about ${need.toFixed(1)} GB of temporary frames)`,
        'Free some disk space, or render the draft only.');
    } catch { /* statfs unsupported */ }
    ok(fs.existsSync(path.join(ROOT, 'storyboard.json')), 'storyboard.json present');
    console.log(`  platform ${os.platform()} ${os.arch()}`);
  },

  async check() {
    const { browser, page, film } = await openFilm(1);
    try {
      const issues = await page.evaluate(() => window.FILM.lint());
      console.log(`Film: ${film.duration.toFixed(1)} s, ${film.scenes.length} scenes, ${film.sfx.length} sound cues`);
      printLint(issues, film);
      await contactSheet(page, film, browser, +(rest.find((r) => /^\d/.test(r)) || 1.5));
      if (issues.length) process.exitCode = 2;
    } finally {
      await browser.close();
    }
  },

  async stills() {
    const times = (rest[0] || '0').split(',').map(Number);
    const { browser, page } = await openFilm(1);
    const dir = path.join(BUILD, 'stills');
    fs.mkdirSync(dir, { recursive: true });
    try {
      for (const t of times) await frame(page, t, path.join(dir, `t${t.toFixed(2).padStart(6, '0')}.png`), 'png');
    } finally {
      await browser.close();
    }
    console.log(`✓ ${times.length} still(s) in build/stills/`);
  },

  async audio() {
    const { browser, film } = await openFilm(1);
    await browser.close();
    await audio(film);
  },

  async render() {
    const final = flag('final');
    const fps = final ? 60 : 30;
    const frames = path.join(BUILD, 'frames');
    const { browser, page, film } = await openFilm(final ? 2 : 1);
    try {
      const issues = await page.evaluate(() => window.FILM.lint());
      if (issues.length) printLint(issues, film);
      await renderFrames(page, film, fps, frames);
      if (final) await frame(page, film.posterTime, path.join(BUILD, 'poster.png'), 'png');
      await browser.close();
      await audio(film);
      if (!final) {
        await encode({ fps, dir: frames, out: path.join(BUILD, 'film-draft.mp4'), crf: 20 });
      } else {
        await encode({ fps, dir: frames, out: path.join(BUILD, 'film-1080p60.mp4') });
        await encode({ fps, dir: frames, out: path.join(BUILD, 'film-4k.mp4'), scale: '3840:2160' });
        await encode({ fps, dir: frames, out: path.join(BUILD, 'film-share.mp4'), crf: 23, outFps: 30 });
        fs.writeFileSync(path.join(BUILD, 'captions.srt'), srt(film));
        console.log('✓ build/poster.png, build/captions.srt');
      }
    } finally {
      await browser.close().catch(() => {});
      // Frames are large (~2.5 GB per minute for --final); keep them only on request.
      if (!flag('keep-frames')) fs.rmSync(frames, { recursive: true, force: true });
    }
  },

  help() {
    console.log(fs.readFileSync(url.fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1).filter((l, i, a) => a.slice(0, i + 1).every((x) => x.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  },
};

try {
  await (commands[cmd] || commands.help)();
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
