// Full-page screenshot of a URL at a given width, via raw CDP.
// usage: node shot-url.mjs <url> <out.png> <width> [mobile=1]
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const [, , url, out, widthArg, mobileArg] = process.argv;
const width = Number(widthArg || 1440);
const mobile = mobileArg === '1';

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-proxy-server', '--proxy-bypass-list=*',
  '--remote-debugging-port=9445', '--user-data-dir=/tmp/chrome-shot-' + Date.now(), 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver = null;
for (let i = 0; i < 60; i++) {
  try { ver = await (await fetch('http://127.0.0.1:9445/json/version')).json(); break; } catch { await sleep(250); }
}
if (!ver) throw new Error('chrome did not start');

const tgt = await (await fetch('http://127.0.0.1:9445/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });
await send('Page.navigate', { url });
await sleep(1400);
if (process.argv[6] === 'open') { await send('Runtime.evaluate', { expression: "document.querySelectorAll('details').forEach(d=>d.open=true)" }); await sleep(500); }
const h = await send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true });
const height = Math.min(h.result.result.value, 12000);
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
await sleep(400);
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
await writeFile(out, Buffer.from(shot.result.data, 'base64'));
console.log(`${out} ${width}x${height}`);
ws.close();
chrome.kill();
