const { app, BrowserWindow, dialog, ipcMain, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

let mainWindow = null;
let serverHandle = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

async function boot() {
  process.env.POWERHTML_DESKTOP = '1';
  // 默认数据目录仍在 %APPDATA%\Power HTML\data；设置 POWERHTML_DATA_DIR 可用于便携/测试隔离
  const dataDir = process.env.POWERHTML_DATA_DIR
    ? path.resolve(process.env.POWERHTML_DATA_DIR)
    : path.join(app.getPath('userData'), 'data');
  const serverEntry = pathToFileURL(path.join(__dirname, '..', 'server', 'index.mjs')).href;
  const { startServer } = await import(serverEntry);
  serverHandle = await startServer({
    port: 0,
    dataDir,
    staticDir: path.join(__dirname, '..', 'dist'),
    silent: true,
  });

  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 960,
    minWidth: 1180,
    minHeight: 760,
    title: 'Power HTML',
    backgroundColor: '#0b0c0f',
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(serverHandle.url)) return { action: 'allow' };
    if (/^https?:/i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  ipcMain.handle('powerhtml:save-file', async (_event, payload) => {
    try {
      const name = String(payload?.name || '未命名.html').replace(/[\\/:*?"<>|]/g, '-');
      const filters = Array.isArray(payload?.filters) ? payload.filters : [{ name: 'HTML 文件', extensions: ['html'] }];
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        defaultPath: path.join(app.getPath('documents'), name),
        filters,
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      if (payload?.encoding === 'base64') {
        await fs.writeFile(filePath, Buffer.from(String(payload.content || ''), 'base64'));
      } else {
        await fs.writeFile(filePath, String(payload?.content ?? ''), 'utf8');
      }
      return { ok: true, path: filePath };
    } catch (e) {
      return { ok: false, error: e.message || '保存失败' };
    }
  });

  ipcMain.handle('powerhtml:open-text-file', async (_event, payload) => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        properties: ['openFile'],
        filters: Array.isArray(payload?.filters) ? payload.filters : [{ name: '所有文件', extensions: ['*'] }],
      });
      if (canceled || !filePaths?.length) return { ok: false, canceled: true };
      const content = await fs.readFile(filePaths[0], 'utf8');
      return { ok: true, path: filePaths[0], content };
    } catch (e) {
      return { ok: false, error: e.message || '读取失败' };
    }
  });

  ipcMain.handle('powerhtml:app-info', async () => ({
    version: app.getVersion(),
    dataDir,
    platform: process.platform,
    electron: process.versions.electron,
    serverUrl: serverHandle.url,
  }));

  await mainWindow.loadURL(serverHandle.url);
}

app.whenReady().then(boot).catch((err) => {
  dialog.showErrorBox('Power HTML 启动失败', String(err?.stack || err));
  app.quit();
});

app.on('before-quit', () => {
  try {
    serverHandle?.server?.close();
  } catch {
    /* noop */
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});