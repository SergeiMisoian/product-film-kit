// Capture helpers for capture.mjs: real screenshots at 2x, measured element boxes,
// and a privacy guard that stops the run if a screen looks like it shows real data.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { launchBrowser } from './tools.mjs';

const STYLE = '*{caret-color:transparent!important;transition:none!important;animation:none!important;scroll-behavior:auto!important}'
  + '::-webkit-scrollbar{display:none}*:focus,*:focus-visible{outline:none!important}';

// Fictional-data conventions the guard accepts without complaint.
const SAFE_EMAIL = /[@.]example\.(com|org|net)$|@[\w.-]+\.(test|example|invalid|localhost)$/i;
const SAFE_PHONE_DIGITS = /^(1?555\d{0,1}01\d\d|0{4,}|.*55501\d\d$|.*7700900\d{3}$)/;
const IMAGE_FILE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;
const DATE_LIKE = /^\(?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{2,4})/;

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

export function privacyFindings(text, allow = []) {
  const allowed = (value) => allow.some((rule) => new RegExp(rule, 'i').test(value));
  const out = [];
  for (const m of text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) {
    if (!SAFE_EMAIL.test(m[0]) && !IMAGE_FILE.test(m[0]) && !allowed(m[0])) out.push(`email ${m[0]}`);
  }
  // International (+..., 00...) and national formats with separators, e.g. 415-867-5309, 020 7946 0958.
  for (const m of text.matchAll(/(?<![\w-])(?:\+|00|\(?0?\d{2,4}\)?[\s.-])[\d\s().-]{6,}\d(?![\w-])/g)) {
    const raw = m[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15 || DATE_LIKE.test(raw) || /\d{2}:\d{2}/.test(raw)) continue;
    if (SAFE_PHONE_DIGITS.test(digits.replace(/^(00|\+)?\d{0,3}?(?=555|0000|7700)/, '')) || allowed(raw)) continue;
    out.push(`phone ${raw}`);
  }
  for (const m of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) {
    const digits = m[0].replace(/\D/g, '');
    const epochLike = /^1[5-9]\d{11}$/.test(digits);
    if (digits.length >= 13 && !epochLike && luhn(digits) && !/^(4242|4000|5555|3782)/.test(digits) && !allowed(m[0])) {
      out.push(`card-like number ${m[0]}`);
    }
  }
  for (const m of text.matchAll(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]){11,30}\b/g)) {
    const compact = m[0].replace(/\s/g, '');
    if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact) && /\d{6}/.test(compact) && !allowed(m[0])) out.push(`IBAN-like value ${m[0]}`);
  }
  const SECRET = /\b(?:sk-(?:proj-|ant-)?[\w-]{20,}|(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[\w]{20,}|xox[abpors]-[\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})/g;
  for (const m of text.matchAll(SECRET)) out.push(`secret-like token ${m[0].slice(0, 10)}…`);
  return out;
}

export async function startCapture({
  out = 'shots',
  viewport = { width: 1600, height: 1000 },
  deviceScaleFactor = 2,
  bypassCSP = false,
  allow = [],
  fixedTime = null,
} = {}) {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launchBrowser();
  const shots = {};
  const boxes = {};
  const problems = [];

  const servers = [];
  // Start the product (e.g. `npm start`) and wait until it answers on `port`; finish() stops it.
  async function server(command, { cwd = '.', port, env = {}, timeout = 60000 } = {}) {
    const child = spawn(command, { cwd, shell: true, detached: process.platform !== 'win32', stdio: 'ignore',
      env: { ...process.env, PORT: String(port), ...env } });
    servers.push(child);
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (child.exitCode !== null) throw new Error(`server "${command}" exited with code ${child.exitCode}`);
      try { await fetch(`http://localhost:${port}`); console.log(`  server up on :${port}`); return `http://localhost:${port}`; } catch { /* not yet */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`server "${command}" did not answer on port ${port} within ${timeout / 1000} s`);
  }

  async function page(url, { storageState, headers } = {}) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor, bypassCSP, storageState, extraHTTPHeaders: headers });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log(`  page error: ${e.message}`));
    if (fixedTime) await p.clock.setFixedTime(new Date(fixedTime));
    if (url) await p.goto(url, { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: STYLE }).catch(() => console.log('  note: CSP blocked the capture style; pass bypassCSP: true'));
    await p.waitForTimeout(400);
    return p;
  }

  // Screenshot + measure. `targets` maps a box name to a Playwright selector.
  async function shot(p, name, { fullPage = false, targets = {} } = {}) {
    await p.waitForTimeout(250);
    const file = path.join(out, `${name}.png`);
    await p.screenshot({ path: file, fullPage });
    const size = await p.evaluate((full) => ({
      w: window.innerWidth,
      h: full ? Math.max(document.documentElement.scrollHeight, window.innerHeight) : window.innerHeight,
    }), fullPage);
    shots[name] = { file: file.split(path.sep).join('/'), width: size.w * deviceScaleFactor, height: size.h * deviceScaleFactor };
    // Viewport shots use viewport coordinates; full-page shots need the scroll offset added.
    const offset = fullPage ? await p.evaluate(() => ({ x: window.scrollX, y: window.scrollY })) : { x: 0, y: 0 };
    boxes[name] = boxes[name] || {};
    for (const [key, selector] of Object.entries(targets)) {
      const box = await p.locator(selector).first().boundingBox().catch(() => null);
      if (!box) { problems.push(`${name}: box "${key}" not found (${selector})`); continue; }
      boxes[name][key] = [box.x + offset.x, box.y + offset.y, box.width, box.height].map((v) => Math.round(v * deviceScaleFactor));
    }
    const text = await p.evaluate(() => [document.body.innerText, ...[...document.querySelectorAll('input, textarea')].map((e) => e.value)].join('\n'));
    const findings = privacyFindings(text, allow);
    if (findings.length) {
      // Never keep a frame that may show real data.
      fs.rmSync(file, { force: true });
      delete shots[name];
      findings.forEach((f) => problems.push(`${name}: looks like real data — ${f} (screenshot deleted)`));
      console.log(`  ✗ shot ${name} removed by the privacy guard`);
      return null;
    }
    console.log(`  shot ${name} ${shots[name].width}x${shots[name].height}`);
    return shots[name];
  }

  async function finish() {
    await browser.close();
    for (const child of servers) {
      try { process.platform === 'win32' ? child.kill() : process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ }
    }
    fs.writeFileSync(path.join(out, 'shots.json'), JSON.stringify({ shots, boxes }, null, 1));
    if (problems.length) {
      console.log('\nCapture problems:');
      problems.forEach((p) => console.log(`  - ${p}`));
      if (problems.some((p) => p.includes('looks like real data'))) {
        console.log('\nPrivacy guard: use fictional data (emails @example.com, phones like +1 555 0100),'
          + ' or add a reviewed pattern to `allow` in startCapture().');
      }
      process.exitCode = 1;
    }
    return { shots, boxes, problems };
  }

  return { server, page, shot, finish, browser };
}
