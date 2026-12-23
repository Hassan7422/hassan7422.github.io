// Layout checks in a real Chrome: horizontal overflow, font loading, small targets.
// usage: node check.mjs <url-or-file> [widths...]
import { spawn } from 'node:child_process';

const [, , target, ...widthArgs] = process.argv;
const widths = (widthArgs.length ? widthArgs : ['1440', '390', '320']).map(Number);
const url = /^https?:/.test(target) ? target : 'file://' + target;

const chrome = spawn('google-chrome', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-proxy-server', '--proxy-bypass-list=*',
  '--remote-debugging-port=9444', '--user-data-dir=/tmp/chrome-check-' + Date.now(), 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver = null;
for (let i = 0; i < 60; i++) {
  try { ver = await (await fetch('http://127.0.0.1:9444/json/version')).json(); break; } catch { await sleep(250); }
}
if (!ver) throw new Error('chrome did not start');

const tgt = await (await fetch('http://127.0.0.1:9444/json/new?about:blank', { method: 'PUT' })).json();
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
await send('Runtime.enable');

const probe = [
  '(() => {',
  '  const de = document.documentElement;',
  '  const vw = window.innerWidth;',
  '  const over = [];',
  '  for (const el of document.querySelectorAll("body *")) {',
  '    const r = el.getBoundingClientRect();',
  '    if (r.width === 0 && r.height === 0) continue;',
  '    if (r.right > vw + 1 || r.left < -1) {',
  '      const cls = typeof el.className === "string" ? el.className.trim().replace(/\\s+/g, ".") : "";',
  '      over.push(el.tagName.toLowerCase() + (cls ? "." + cls : "") + " [" + Math.round(r.left) + "," + Math.round(r.right) + "]");',
  '    }',
  '  }',
  '  const code = document.querySelector(".code");',
  '  const small = Array.from(document.querySelectorAll("a.btn, .tab, .f, .go-link, .lnk"))',
  '    .map(el => { const r = el.getBoundingClientRect(); return { t: el.textContent.trim().slice(0, 20), h: Math.round(r.height) }; })',
  '    .filter(x => x.h < 24);',
  '  const h1 = document.querySelector("h1").getBoundingClientRect();',
  '  return {',
  '    vw, scrollWidth: de.scrollWidth, docHeight: de.scrollHeight,',
  '    fonts: document.fonts.status,',
  '    interLoaded: document.fonts.check("16px Inter"),',
  '    monoLoaded: document.fonts.check("16px \\"JetBrains Mono\\""),',
  '    codeScroll: code ? code.scrollWidth - code.clientWidth : null,',
  '    codeWhiteSpace: code ? getComputedStyle(code).whiteSpace : null,',
  '    h1Size: getComputedStyle(document.querySelector("h1")).fontSize,',
  '    h1Height: Math.round(h1.height),',
  '    overflowCount: over.length, overflow: over.slice(0, 8),',
  '    smallTargets: small,',
  '  };',
  '})()',
].join('\n');

const out = [];
for (const w of widths) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(1400);
  const res = await send('Runtime.evaluate', { expression: probe, returnByValue: true });
  const val = res.result && res.result.result ? res.result.result.value : undefined;
  out.push({ width: w, ...(val || { error: JSON.stringify(res.result && res.result.exceptionDetails || res).slice(0, 400) }) });
}
console.log(JSON.stringify(out, null, 2));
ws.close();
chrome.kill();
