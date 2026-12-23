// Screenshot one element by selector, at a given viewport width.
// usage: node shot-el.mjs <url> <selector> <out.png> <width> [openDetails=1]
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const [, , url, sel, out, widthArg, openArg] = process.argv;
const width = Number(widthArg || 1440);
const openAll = openArg === '1';

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-proxy-server', '--proxy-bypass-list=*',
  '--remote-debugging-port=9446', '--user-data-dir=/tmp/chrome-el-' + Date.now(), 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver = null;
for (let i = 0; i < 60; i++) { try { ver = await (await fetch('http://127.0.0.1:9446/json/version')).json(); break; } catch { await sleep(250); } }
if (!ver) throw new Error('chrome did not start');
const tgt = await (await fetch('http://127.0.0.1:9446/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
await send('Page.navigate', { url });
await sleep(1200);
if (openAll) { await send('Runtime.evaluate', { expression: 'document.querySelectorAll("details").forEach(d=>d.open=true)' }); await sleep(400); }
await send('Runtime.evaluate', { expression: `document.querySelectorAll("img[loading=lazy]").forEach(i=>{i.loading="eager"})` });
await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{const imgs=[...document.images];for(const i of imgs){if(!i.complete){i.loading='eager';i.src=i.src;}}await Promise.all(imgs.map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000);})));await new Promise(r=>setTimeout(r,300));return imgs.map(i=>[i.src.split('/').pop(),i.naturalWidth,i.complete]);})()` });
await sleep(400);
const r = await send('Runtime.evaluate', { expression: `(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const b=el.getBoundingClientRect();return {x:b.x+window.scrollX,y:b.y+window.scrollY,w:b.width,h:b.height};})()`, returnByValue: true });
const rect = r.result?.result?.value;
if (!rect) { console.error('selector not found', sel); process.exit(2); }
console.log(JSON.stringify(rect));
await send('Emulation.setDeviceMetricsOverride', { width, height: Math.ceil(rect.h) + 80, deviceScaleFactor: 1, mobile: width < 700 });
await sleep(300);
await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{const imgs=[...document.images];imgs.forEach(i=>{i.loading='eager';});await Promise.all(imgs.map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,4000);})));await new Promise(r=>setTimeout(r,500));return imgs.filter(i=>!i.complete).length;})()` });
await sleep(500);
const r2 = await send('Runtime.evaluate', { expression: `(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const b=el.getBoundingClientRect();return {x:b.x+window.scrollX,y:b.y+window.scrollY,w:b.width,h:b.height};})()`, returnByValue: true });
const rect2 = r2.result?.result?.value || rect;
const shot = await send('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
  clip: { x: Math.floor(rect2.x) - 8, y: Math.floor(rect2.y) - 8, width: Math.ceil(rect2.w) + 16, height: Math.ceil(rect2.h) + 16, scale: 1 },
});
await writeFile(out, Buffer.from(shot.result.data, 'base64'));
console.log('wrote', out);
ws.close(); chrome.kill();
process.exit(0);
