const { app, BrowserWindow, shell, session, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

// Set Application User Model ID for Windows Taskbar grouping and icon display
app.setAppUserModelId('com.clerisys.apnakhata.pc');

// IPC handler for clean desktop app exit
ipcMain.on('app:exit', () => {
  app.quit();
});

// IPC handler for clean interface reload without losing local ledger data
ipcMain.on('app:reload', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.reload();
  }
});

// IPC handler to invoke Windows NSIS uninstaller
ipcMain.handle('app:uninstall', async () => {
  try {
    if (!app.isPackaged) {
      return {
        ok: false,
        message: 'Running in development mode. Uninstaller is only available in packaged desktop installation.',
      };
    }

    const exeDir = path.dirname(app.getPath('exe'));
    const candidateNames = [
      'Uninstall Apna Khata.exe',
      `Uninstall ${app.name || 'Apna Khata'}.exe`,
      'Uninstall.exe',
    ];

    let uninstallerPath = null;
    for (const name of candidateNames) {
      const fullPath = path.join(exeDir, name);
      if (fs.existsSync(fullPath)) {
        uninstallerPath = fullPath;
        break;
      }
    }

    if (!uninstallerPath) {
      return {
        ok: false,
        message: 'Uninstaller file not found. Please open Windows Settings > Apps > Installed Apps to uninstall.',
      };
    }

    // Launch uninstaller detached so it continues after app exits
    const child = spawn(uninstallerPath, [], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    setTimeout(() => {
      app.quit();
    }, 400);

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err && err.message ? err.message : 'Failed to launch uninstaller.',
    };
  }
});

// Ensure fixed userData path for persistent localStorage & IndexedDB across updates
const appDataPath = app.getPath('appData');
app.setPath('userData', path.join(appDataPath, 'ApnaKhataPC'));

// Handle single instance lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

let mainWindow = null;
let splashWindow = null;
let splashStartTime = 0;

function createSplashWindow() {
  splashStartTime = Date.now();
  splashWindow = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    center: true,
    show: false,
    icon: path.join(__dirname, '../build/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  splashWindow.loadFile(path.join(__dirname, 'splash.html'));

  splashWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.show();
    }
  });

  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    title: 'Apna Khata — Retail Accounting',
    icon: path.join(__dirname, '../build/icon.png'),
    width: 1366,
    height: 860,
    minWidth: 1280,
    minHeight: 800,
    autoHideMenuBar: true,
    backgroundColor: '#FFFFFF',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
      spellcheck: false,
      allowRunningInsecureContent: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => {
    const elapsed = Date.now() - splashStartTime;
    const remainingTime = Math.max(0, 1600 - elapsed);

    setTimeout(() => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close();
        splashWindow = null;
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.maximize();
        mainWindow.show();
        mainWindow.focus();
      }
    }, remainingTime);
  });

  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  // Block unauthorized in-window navigation redirects
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    try {
      const parsedUrl = new URL(navigationUrl);
      if (parsedUrl.protocol === 'file:' || (isDev && parsedUrl.hostname === 'localhost')) {
        return;
      }
    } catch {
      // Ignore URL parsing errors
    }
    event.preventDefault();
    shell.openExternal(navigationUrl);
  });

  // Block unauthorized popup windows & route external links (WhatsApp, tel, mailto) to default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('http:') ||
      url.startsWith('https:') ||
      url.startsWith('mailto:') ||
      url.startsWith('tel:')
    ) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (isDev && process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL);
  } else if (isDev && process.env.ELECTRON_DEV === '1') {
    mainWindow.loadURL('http://localhost:3001');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  // Enforce strict Content Security Policy (CSP) header
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self' 'unsafe-inline' data: blob: https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://*; font-src 'self' data: https://fonts.gstatic.com;"
        ],
      },
    });
  });

  createSplashWindow();
  createMainWindow();

  if (app.isPackaged && autoUpdater) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('error', () => {
      // Fail silently when offline or GitHub release is unreachable
    });
    autoUpdater.on('update-downloaded', info => {
      const targetWin = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
      dialog
        .showMessageBox(targetWin, {
          type: 'info',
          buttons: ['Restart & Install Now', 'Later'],
          defaultId: 0,
          cancelId: 1,
          title: 'Apna Khata Update Ready',
          message: `Version ${info && info.version ? info.version : 'new'} has been downloaded.`,
          detail: 'Restart Apna Khata now to apply the update. All your offline khata and stock data remains preserved.',
        })
        .then(result => {
          if (result.response === 0) {
            autoUpdater.quitAndInstall();
          }
        })
        .catch(() => {});
    });
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, 4000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
