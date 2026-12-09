// Headless test: serve the folder on localhost, open a page in Chrome with a WAV file
// as fake microphone, wait, read measurements and take a screenshot.
// usage: node run_test.mjs <page path relative to Oscilloscope2Ch> <wav> <out.png> [waitMs] [clickStart]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const [,, page, wav, outPng, waitMs = '2500', clickStart = '0', evalExpr = ''] = process.argv;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const srv = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); res.end(b); });
}).listen(0);
const port = srv.address().port;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'scopetest-'));
const dbg = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${dbg}`, `--user-data-dir=${prof}`,
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`,
  '--autoplay-policy=no-user-gesture-required', '--no-first-run', 'about:blank'], {stdio: 'ignore'});

const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${dbg}/json/list`)).json()).find(t => t.type === 'page'); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({id: i, method, params})); });

await send('Emulation.setDeviceMetricsOverride', {width: 1180, height: 820, deviceScaleFactor: 2, mobile: false});
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', {url: /^(file|https?):/.test(page) ? page : `http://127.0.0.1:${port}/${page}`});
await sleep(1200);
if (clickStart === '1') await send('Runtime.evaluate', {expression: "document.getElementById('btnStart').click()"});
await sleep(+waitMs);
if (evalExpr) await send('Runtime.evaluate', {expression: evalExpr, awaitPromise: true});
const r = await send('Runtime.evaluate', {expression: "JSON.stringify(window.__scope ? {fs:__scope.fs, inCh:__scope.inChannels, trig:__scope.trig, meas:__scope.meas, test:window.__testOut} : null)", returnByValue: true});
console.log(r.result.result.value);
const shot = await send('Page.captureScreenshot', {format: 'png'});
fs.writeFileSync(outPng, Buffer.from(shot.result.data, 'base64'));
ws.close(); chrome.kill(); srv.close();
setTimeout(() => { try { fs.rmSync(prof, {recursive: true, force: true}); } catch {} process.exit(0); }, 500);
