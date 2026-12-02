// Shared helpers: find Chrome and ffmpeg, run ffmpeg.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

const CHROME_CANDIDATES = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    `${os.homedir()}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
  win32: [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    `${process.env.LOCALAPPDATA || ''}\\Google\\Chrome\\Application\\chrome.exe`,
  ],
};

export function chromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  return (CHROME_CANDIDATES[os.platform()] || []).find((p) => fs.existsSync(p)) || null;
}

export async function launchBrowser({ headless = true } = {}) {
  const { chromium } = await import('playwright-core');
  const executablePath = chromePath();
  if (!executablePath) {
    throw new Error('Chrome not found. Install Google Chrome or set CHROME_PATH to a Chromium-based browser.');
  }
  return chromium.launch({ executablePath, headless });
}

export async function ffmpegPath() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  try {
    const mod = await import('ffmpeg-static');
    if (mod.default && fs.existsSync(mod.default)) return mod.default;
  } catch { /* fall through */ }
  try {
    return execFileSync(os.platform() === 'win32' ? 'where' : 'which', ['ffmpeg']).toString().split(/\r?\n/)[0].trim() || null;
  } catch {
    return null;
  }
}

export async function ffmpeg(args, { quiet = true } = {}) {
  const bin = await ffmpegPath();
  if (!bin) throw new Error('ffmpeg not found. Run `npm install` (installs ffmpeg-static) or set FFMPEG_PATH.');
  return execFileSync(bin, ['-hide_banner', ...(quiet ? ['-loglevel', 'error'] : []), ...args], { stdio: quiet ? 'pipe' : 'inherit', maxBuffer: 1 << 30 });
}

// Decode any audio file to interleaved stereo float32 at the given sample rate.
export async function decodeAudio(file, sampleRate) {
  const bin = await ffmpegPath();
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(sampleRate), '-']);
    const chunks = [];
    proc.stdout.on('data', (c) => chunks.push(c));
    proc.stderr.on('data', () => {});
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg could not decode ${file}`));
      const buf = Buffer.concat(chunks);
      resolve(new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4));
    });
  });
}
