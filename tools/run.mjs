/* Run a snippet inside the page over CDP, then screenshot.
   Usage: node tools/run.mjs <url> <out.png> <w> <h> <jsFile> */
import fs from 'node:fs';

const [, , url, out, w, h, jsFile] = process.argv;
const PORT = process.env.CDP_PORT || '9223';
const source = fs.readFileSync(jsFile, 'utf8');

const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const entry = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) entry.reject(new Error(msg.error.message));
    else entry.resolve(msg.result);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: Number(w),
  height: Number(h),
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Emulation.setEmulatedMedia', {
  features: [{ name: 'prefers-color-scheme', value: process.env.DARK === '1' ? 'dark' : 'light' }],
});
// make the flow deterministic: no speech recognition in headless
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `try { Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true }); } catch (e) {} try { Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true }); } catch (e) {}`,
});

await send('Page.navigate', { url: 'about:blank' });
await new Promise((r) => setTimeout(r, 400));
await send('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 1800));

const result = await send('Runtime.evaluate', {
  expression: source,
  awaitPromise: true,
  returnByValue: true,
});
console.log('eval:', JSON.stringify(result.result?.value ?? result.exceptionDetails ?? null));

await new Promise((r) => setTimeout(r, 400));
const { data } = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(out, Buffer.from(data, 'base64'));
ws.close();
console.log('saved', out);
