// Viewport screenshot (not full page) after scrolling to a selector.
// usage: node shot-view.mjs <url> <out.png> <width> [scrollSelector]
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
const [, , url, out, widthArg, scrollSel] = process.argv;
const width = Number(widthArg || 1440);
const chrome = spawn('google-chrome', ['--headless=new','--disable-gpu','--no-sandbox','--hide-scrollbars','--force-device-scale-factor=1','--no-proxy-server','--proxy-bypass-list=*','--remote-debugging-port=9447','--user-data-dir=/tmp/chrome-view-'+Date.now(),'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver = null;
for (let i = 0; i < 60; i++) { try { ver = await (await fetch('http://127.0.0.1:9447/json/version')).json(); break; } catch { await sleep(250); } }
if (!ver) throw new Error('chrome did not start');
const tgt = await (await fetch('http://127.0.0.1:9447/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
await send('Page.navigate', { url });
await sleep(1500);
if (scrollSel) {
  await send('Runtime.evaluate', { expression: `(()=>{const el=document.querySelector(${JSON.stringify(scrollSel)}); if(el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 70));})()` });
  await sleep(900);
}
await sleep(300);
const shot = await send('Page.captureScreenshot', { format: 'png' });
await writeFile(out, Buffer.from(shot.result.data, 'base64'));
console.log('wrote', out);
ws.close(); chrome.kill(); process.exit(0);
