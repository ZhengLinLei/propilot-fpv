// Renders the whole trailer in headless Chrome (Node 22+, no dependencies):
//   npm run dev -- --port 5174   (or any running dev server)
//   node trailer/capture.mjs [http://localhost:5174] [--only-gameplay]
// The cinematic shots are drawn by src/dev/trailer.js on its canvas and saved through /__frame; the
// gameplay shots show the game's HTML menus and HUD, so this script screenshots the page for each of their frames.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const URL_DEV = args.find((a) => a.startsWith('http')) || 'http://localhost:5174';
const ONLY_GP = args.includes('--only-gameplay');
const FRAMES = join(dirname(fileURLToPath(import.meta.url)), 'frames');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;

const profile = mkdtempSync(join(tmpdir(), 'propilot-trailer-'));
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--window-size=1920,1080', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
  '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, id = 0;
const waiting = new Map();
function send(method, params = {}) {
  return new Promise((res, rej) => {
    const i = ++id;
    waiting.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

try {
  let target = null;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch {}
  }
  if (!target) throw new Error('Chrome did not start');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); }
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.enable');
  await send('Page.navigate', { url: URL_DEV });
  for (let i = 0; i < 300; i++) { await sleep(200); if (await evaluate('!!(window.__app && __app.garage && __app.ui.screen === "menu")').catch(() => false)) break; }
  await evaluate(`import('/src/dev/trailer.js').then((t) => { window.__tr = t; })`);
  const shots = await evaluate('__tr.SHOTS.map((s) => !!s.gp)');
  if (!ONLY_GP) {
    console.log('cinematic shots…');
    await evaluate('__tr.render(__app).then(() => 0)');
  }
  for (let si = 0; si < shots.length; si++) {
    if (!shots[si]) continue;
    const { start, n } = await evaluate(`__tr.gpStart(__app, ${si})`);
    console.log(`gameplay shot ${si}: frames ${start}–${start + n - 1}`);
    for (let k = 0; k < n; k++) {
      await evaluate(`__tr.gpFrame(__app, ${k}).then(() => new Promise((r) => requestAnimationFrame(() => r(0))))`);
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 93 });
      writeFileSync(join(FRAMES, String(start + k).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64'));
    }
    await evaluate('__tr.gpEnd(__app)');
  }
  console.log('done');
} finally {
  ws?.close();
  chrome.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
