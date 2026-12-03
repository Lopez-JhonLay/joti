// Capture only the synthetic offline component exports, using an isolated headless Edge.
const fs = require('node:fs');
const { Buffer } = require('node:buffer');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const output = path.resolve('.expo/design-review');
const profile = path.join(output, `browser-${Date.now()}`);
const edge = path.join(
  process.env['ProgramFiles(x86)'],
  'Microsoft/Edge/Application/msedge.exe',
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const browser = spawn(
    edge,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--allow-file-access-from-files',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  let ws;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; !fs.existsSync(portFile) && i < 100; i++) await wait(100);
    const [port, endpoint] = fs
      .readFileSync(portFile, 'utf8')
      .trim()
      .split(/\r?\n/);
    ws = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    let next = 0;
    const pending = new Map();
    ws.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const callback = pending.get(message.id);
      if (callback) {
        pending.delete(message.id);
        if (message.error) callback.reject(message.error);
        else callback.resolve(message.result);
      }
    };
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        const id = ++next;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params, sessionId }));
      });
    const { targetId } = await send('Target.createTarget', {
      url: 'about:blank',
    });
    const { sessionId } = await send('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    const command = (method, params) => send(method, params, sessionId);
    await command('Page.enable');
    const report = [];
    const requested = process.argv.slice(2);
    for (const file of fs
      .readdirSync(output)
      .filter(
        (file) =>
          file.endsWith('.html') &&
          (!requested.length ||
            requested.some((name) => file.startsWith(name))),
      )) {
      const width = Number(file.match(/-(\d+)\.html$/)[1]);
      await command('Emulation.setDeviceMetricsOverride', {
        width,
        height: 844,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await command('Page.navigate', {
        url: pathToFileURL(path.join(output, file)).href,
      });
      await wait(100);
      await command('Runtime.evaluate', {
        expression: 'document.fonts.ready',
        awaitPromise: true,
      });
      const result = await command('Runtime.evaluate', {
        expression: `JSON.stringify([...document.querySelectorAll('[data-label]')].filter(e => e.dataset.label && e.getBoundingClientRect().width > 0 && (e.getBoundingClientRect().right > ${width} + 1 || e.getBoundingClientRect().left < -1)).map(e => ({label:e.dataset.label,x:e.getBoundingClientRect().x,width:e.getBoundingClientRect().width})))`,
        returnByValue: true,
      });
      const capture = await command('Page.captureScreenshot', {
        format: 'png',
      });
      fs.writeFileSync(
        path.join(output, file.replace('.html', '.png')),
        Buffer.from(capture.data, 'base64'),
      );
      report.push({ file, overflow: JSON.parse(result.result.value) });
    }
    fs.writeFileSync(
      path.join(output, 'overflow.json'),
      JSON.stringify(report, null, 2),
    );
    console.log(`Captured ${report.length} offline component layouts.`);
    console.log(JSON.stringify(report.filter((item) => item.overflow.length)));
    await send('Browser.close');
  } finally {
    ws?.close();
    if (browser.exitCode === null) browser.kill();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
