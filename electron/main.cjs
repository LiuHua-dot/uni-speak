/* Electron 外壳：本地 http 起静态服务再加载（origin 是 http://127.0.0.1，安全上下文）。
   所有启动步骤都写日志到 %TEMP%\unispeak-main.log，方便排查。 */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, shell, dialog } = require('electron');

const LOG = path.join(os.tmpdir(), 'unispeak-main.log');
function log(...parts) {
  try {
    fs.appendFileSync(LOG, `[${new Date().toISOString()}] ${parts.join(' ')}\n`);
  } catch {
    /* 忽略 */
  }
}

process.on('uncaughtException', (error) => {
  log('uncaughtException', error && error.stack ? error.stack : String(error));
});
process.on('unhandledRejection', (error) => {
  log('unhandledRejection', error && error.stack ? error.stack : String(error));
});

const ROOT = path.join(__dirname, '..', 'docs');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let rel = '/';
      try {
        rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      } catch {
        /* 根路径 */
      }
      if (rel === '/' || rel === '') rel = '/index.html';
      let file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
      try {
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          file = path.join(ROOT, 'index.html');
        }
      } catch {
        file = path.join(ROOT, 'index.html');
      }
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
      fs.createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

let mainWindow = null;

async function createWindow() {
  log('createWindow start, ROOT =', ROOT, 'exists =', fs.existsSync(path.join(ROOT, 'index.html')));

  const win = new BrowserWindow({
    width: 1180,
    height: 840,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#F6FBF1',
    title: '开口练',
    autoHideMenuBar: true,
    show: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  mainWindow = win;

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    log('did-fail-load', code, desc, url);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    log('render-process-gone', JSON.stringify(details));
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'microphone');
  });

  try {
    const port = await startServer();
    log('server on', port);
    await win.loadURL(`http://127.0.0.1:${port}/`);
    log('loadURL ok');
  } catch (error) {
    log('http 方式失败，退回 file://', error && error.message);
    try {
      await win.loadFile(path.join(ROOT, 'index.html'));
      log('loadFile ok');
    } catch (err) {
      log('loadFile 也失败', err && err.message);
      dialog.showErrorBox('启动失败', String((err && err.message) || err));
    }
  }
}

app.whenReady().then(() => {
  log('app ready, versions', process.versions.electron, process.versions.chrome);
  createWindow().catch((error) => {
    log('createWindow 抛错', error && error.stack);
    dialog.showErrorBox('启动失败', String((error && error.message) || error));
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  log('window-all-closed');
  if (process.platform !== 'darwin') app.quit();
});
