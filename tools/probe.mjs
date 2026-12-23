// Measure the code block's vertical rhythm.
import { spawn } from 'node:child_process';
const url = process.argv[2] || 'file:///workspace/portfolio-site/dist/index.html';
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=9446', '--user-data-dir=/tmp/chrome-p-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let v = null;
for (let i = 0; i < 60; i++) { try { v = await (await fetch('http://127.0.0.1:9446/json/version')).json(); break; } catch { await sleep(250); } }
const t = await (await fetch('http://127.0.0.1:9446/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(t.webSocketDebuggerUrl);
let id = 0; const p = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (m, params = {}) => new Promise((res) => { const i = ++id; p.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params })); });
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url });
await sleep(1200);
const expr = `(() => {
  const code = document.querySelector('.code');
  const lns = [...document.querySelectorAll('.ln')];
  const cs = getComputedStyle(code);
  const r0 = lns[0].getBoundingClientRect(), r1 = lns[1].getBoundingClientRect();
  const cs0 = getComputedStyle(lns[0]);
  const t0 = document.querySelector('.ln .t');
  return {
    codeH: Math.round(code.getBoundingClientRect().height),
    codeLH: cs.lineHeight, codeFS: cs.fontSize,
    lnH: Math.round(r0.height), lnGap: Math.round(r1.top - r0.bottom),
    lnMinHeight: cs0.minHeight, lnLH: cs0.lineHeight, lnDisplay: cs0.display,
    tDisplay: getComputedStyle(t0).display, tLH: getComputedStyle(t0).lineHeight,
    nWidth: Math.round(document.querySelector('.ln .n').getBoundingClientRect().width),
    tLeft: Math.round(t0.getBoundingClientRect().left),
    codeLeft: Math.round(code.getBoundingClientRect().left),
    h1Font: getComputedStyle(document.querySelector('h1')).fontFamily,
    bodyFont: getComputedStyle(document.body).fontFamily
  };
})()`;
const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(res.result.result.value, null, 1));
ws.close(); chrome.kill();
