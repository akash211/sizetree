import { app, BrowserWindow, Menu, clipboard, dialog, ipcMain, shell, screen } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.join(__dirname, '..');
const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const isDev = Boolean(DEV_URL);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** @type {BrowserWindow | null} */
let mainWindow = null;
/** @type {Worker | null} */
let activeWorker = null;

function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const wc = mainWindow.webContents;
  if (!wc.isDestroyed()) wc.send(channel, payload);
}

/* ------------------------------------------------------------------ */
/* Window                                                              */
/* ------------------------------------------------------------------ */

function createWindow() {
  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.min(1480, Math.max(1180, workWidth - 48));
  const height = Math.min(940, Math.max(760, workHeight - 48));

  const iconCandidates = [
    path.join(APP_ROOT, 'build', 'icon.ico'),
    path.join(APP_ROOT, 'build', 'icon.png'),
  ];
  const iconPath = iconCandidates.find((candidate) => fs.existsSync(candidate));

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1120,
    minHeight: 700,
    show: false,
    backgroundColor: '#070b14',
    title: 'SizeTree',
    ...(iconPath ? { icon: iconPath } : {}),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0a0f1c',
      symbolColor: '#cbd5e1',
      height: 48,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    if (isDev && process.env.SIZETREE_DEVTOOLS === '1') {
      mainWindow.webContents.openDevTools({ mode: 'detach' });
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url === mainWindow?.webContents.getURL()) return;
    const allowed = isDev ? url.startsWith(DEV_URL) : url.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  mainWindow.on('closed', () => {
    stopActiveWorker();
    mainWindow = null;
  });

  if (isDev) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(APP_ROOT, 'dist', 'index.html'));
  }
}

function setupMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New scan',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendToRenderer('app:new-scan'),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload', label: 'Reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ */
/* System info                                                         */
/* ------------------------------------------------------------------ */

function listDrives() {
  const drives = [];
  const order = 'CDEFGHIJKLMNOPQRSTUVWXYZAB';
  for (const letter of order) {
    const drivePath = `${letter}:\\`;
    try {
      const stats = fs.statfsSync(drivePath);
      const total = Number(stats.blocks) * Number(stats.bsize);
      const free = Number(stats.bavail) * Number(stats.bsize);
      if (!Number.isFinite(total) || total <= 0) continue;
      drives.push({
        path: drivePath,
        letter: `${letter}:`,
        total,
        free: Math.max(0, Math.min(total, free)),
        used: Math.max(0, total - Math.max(0, Math.min(total, free))),
      });
    } catch {
      // Drive letter not present or not ready — skip it.
    }
  }
  return drives;
}

function safeAppPath(name) {
  try {
    return app.getPath(name);
  } catch {
    return null;
  }
}

function isDirectory(target) {
  if (!target) return false;
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function getQuickFolders() {
  const candidates = [
    { id: 'desktop', name: 'Desktop', icon: 'desktop', path: safeAppPath('desktop') },
    { id: 'downloads', name: 'Downloads', icon: 'downloads', path: safeAppPath('downloads') },
    { id: 'documents', name: 'Documents', icon: 'documents', path: safeAppPath('documents') },
    { id: 'pictures', name: 'Pictures', icon: 'pictures', path: safeAppPath('pictures') },
    { id: 'videos', name: 'Videos', icon: 'videos', path: safeAppPath('videos') },
    { id: 'music', name: 'Music', icon: 'music', path: safeAppPath('music') },
  ];
  const seen = new Set();
  const result = [];
  for (const item of candidates) {
    if (!item.path || seen.has(item.path.toLowerCase()) || !isDirectory(item.path)) continue;
    seen.add(item.path.toLowerCase());
    result.push(item);
  }
  return result;
}

function getSystemInfo() {
  return {
    platform: process.platform,
    homeDir: os.homedir(),
    userName: (() => {
      try {
        return os.userInfo().username;
      } catch {
        return '';
      }
    })(),
    defaultPath: os.homedir(),
    drives: process.platform === 'win32' ? listDrives() : [],
    quickFolders: getQuickFolders(),
    appVersion: app.getVersion(),
  };
}

/* ------------------------------------------------------------------ */
/* Scanning                                                            */
/* ------------------------------------------------------------------ */

function stopActiveWorker() {
  if (!activeWorker) return;
  const worker = activeWorker;
  activeWorker = null;
  worker.removeAllListeners();
  worker.on('error', () => {});
  worker.on('exit', () => {});
  worker.terminate().catch(() => {});
}

function normalizeTargetPath(rawTarget) {
  let target = rawTarget.trim();
  // "Copy as path" in Explorer wraps paths in quotes.
  if (target.length >= 2 && target.startsWith('"') && target.endsWith('"')) {
    target = target.slice(1, -1).trim();
  }
  if (target === '~') return os.homedir();
  if (target.startsWith('~/') || target.startsWith('~\\')) {
    return path.join(os.homedir(), target.slice(1));
  }
  return path.resolve(target);
}

function handleScanStart(_event, rawTarget) {
  if (typeof rawTarget !== 'string' || !rawTarget.trim()) {
    return { ok: false, error: 'Enter a folder or drive path to scan.' };
  }

  const target = normalizeTargetPath(rawTarget);
  let stats;
  try {
    stats = fs.statSync(target);
  } catch (err) {
    const code = err && err.code;
    return {
      ok: false,
      error: code === 'ENOENT'
        ? `We couldn't find "${target}". Check the path and try again.`
        : `Can't open "${target}" (${code || 'error'}).`,
    };
  }
  if (!stats.isDirectory()) {
    return { ok: false, error: 'That path points to a file. Pick the folder that contains it instead.' };
  }

  stopActiveWorker();

  let worker;
  try {
    worker = new Worker(new URL('./scan-worker.js', import.meta.url), {
      workerData: { rootPath: target },
    });
  } catch (err) {
    return { ok: false, error: (err && err.message) || 'Could not start the scanner.' };
  }
  activeWorker = worker;

  let settled = false;

  const releaseWorker = () => {
    if (activeWorker === worker) activeWorker = null;
    worker.removeAllListeners();
    worker.on('error', () => {});
    worker.on('exit', () => {});
    worker.terminate().catch(() => {});
  };

  worker.on('message', (msg) => {
    if (activeWorker !== worker) return;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'progress') {
      sendToRenderer('scan:progress', msg);
    } else if (msg.type === 'done') {
      settled = true;
      sendToRenderer('scan:complete', msg.payload);
      releaseWorker();
    } else if (msg.type === 'error') {
      settled = true;
      sendToRenderer('scan:error', { message: msg.message || 'Scan failed.' });
      releaseWorker();
    }
  });

  worker.on('error', (err) => {
    if (activeWorker !== worker || settled) return;
    settled = true;
    sendToRenderer('scan:error', { message: (err && err.message) || 'The scanner stopped unexpectedly.' });
    releaseWorker();
  });

  worker.on('exit', (code) => {
    if (activeWorker !== worker || settled) return;
    settled = true;
    activeWorker = null;
    sendToRenderer('scan:error', { message: `The scanner stopped unexpectedly (code ${code}).` });
  });

  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

function registerIpc() {
  ipcMain.handle('app:get-system-info', () => getSystemInfo());

  ipcMain.handle('app:pick-folder', async (_event, rawDefault) => {
    const fallback = os.homedir();
    let defaultPath = fallback;
    if (typeof rawDefault === 'string' && rawDefault.trim()) {
      try {
        const candidate = normalizeTargetPath(rawDefault);
        if (isDirectory(candidate)) defaultPath = candidate;
        else {
          const parent = path.dirname(candidate);
          if (isDirectory(parent)) defaultPath = parent;
        }
      } catch {
        defaultPath = fallback;
      }
    }
    const options = {
      title: 'Choose a folder to analyze',
      defaultPath,
      properties: ['openDirectory'],
      buttonLabel: 'Select folder',
    };
    const result = mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('scan:start', handleScanStart);

  ipcMain.handle('app:copy-text', (_event, text) => {
    if (typeof text !== 'string') return false;
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle('scan:cancel', () => {
    if (!activeWorker) return;
    stopActiveWorker();
    sendToRenderer('scan:cancelled');
  });

  ipcMain.handle('shell:open', async (_event, target) => {
    if (typeof target !== 'string' || !target.trim()) return 'Invalid path.';
    return shell.openPath(target);
  });

  ipcMain.handle('shell:reveal', (_event, target) => {
    if (typeof target !== 'string' || !target.trim()) return;
    shell.showItemInFolder(target);
  });

  ipcMain.handle('shell:trash', async (_event, target) => {
    if (typeof target !== 'string' || !target.trim()) {
      return { ok: false, error: 'Invalid path.' };
    }
    const resolved = path.resolve(target);
    if (path.dirname(resolved) === resolved) {
      return { ok: false, error: 'Drive or share roots cannot be moved to the Recycle Bin.' };
    }
    try {
      await shell.trashItem(resolved);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: (err && err.message) || 'Windows could not move this item to the Recycle Bin.',
      };
    }
  });

  ipcMain.on('window:set-titlebar-theme', (event, theme) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed() || !theme || typeof theme !== 'object') return;
    const color = typeof theme.color === 'string' && HEX_COLOR.test(theme.color) ? theme.color : '#0a0f1c';
    const symbolColor = typeof theme.symbolColor === 'string' && HEX_COLOR.test(theme.symbolColor) ? theme.symbolColor : '#cbd5e1';
    try {
      win.setTitleBarOverlay({ color, symbolColor, height: 48 });
    } catch {
      // Not supported on this platform — harmless.
    }
  });
}

/* ------------------------------------------------------------------ */
/* App lifecycle                                                       */
/* ------------------------------------------------------------------ */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    registerIpc();
    setupMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    stopActiveWorker();
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    stopActiveWorker();
  });
}
