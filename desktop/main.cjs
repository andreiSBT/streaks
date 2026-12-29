// Electron shell for the desktop app. It serves the static web export in
// ../dist through a custom app:// protocol, so Expo's absolute asset paths
// (/_expo/static/...) resolve and localStorage persists between launches.
// Set STREAKS_DEV_URL (e.g. http://localhost:8081) to load the dev server instead.
//
// Closing the window hides it instead of quitting, so the app keeps timing
// reminders in the background. Quit from the tray icon (Windows/Linux), the
// Dock or Cmd+Q (macOS). It can also start hidden at login.

const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, nativeTheme, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');

// Name the app (menu bar, dock, and the folder its data is stored in).
app.setName('Streaks');

// One copy at a time: launching it again brings the existing window back.
if (!app.requestSingleInstanceLock()) app.quit();

const mac = process.platform === 'darwin';
// Login items can be set on macOS and Windows only.
const loginItemsSupported = mac || process.platform === 'win32';
const HIDDEN_ARG = '--hidden';

let win = null;
let tray = null;
let quitting = false;

function startedHidden() {
  return process.argv.includes(HIDDEN_ARG) || (mac && app.getLoginItemSettings().wasOpenedAsHidden);
}

function showWindow() {
  if (!win) return createWindow(true);
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow(visible) {
  win = new BrowserWindow({
    width: 480,
    height: 820,
    minWidth: 360,
    minHeight: 500,
    title: 'Streaks',
    icon: ICON,
    // Match the app's background so there's no white flash in dark mode.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#121212' : '#F6F5F2',
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
      // Keep timers on time while the window is hidden, so reminders aren't late.
      backgroundThrottling: false,
    },
  });
  if (visible) win.once('ready-to-show', () => win.show());

  // Hide instead of closing, so reminders keep working; really quit only when asked.
  win.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
  });
  win.on('closed', () => {
    win = null;
  });

  // Open external links in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadURL(process.env.STREAKS_DEV_URL || 'app://streaks/');
}

function createTray() {
  // macOS keeps the Dock icon instead; a tray icon is the Windows/Linux way back in.
  if (mac) return;
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Streaks');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Streaks', click: showWindow },
      { type: 'separator' },
      { label: 'Quit Streaks', click: () => app.quit() },
    ]),
  );
  tray.on('click', showWindow);
}

ipcMain.on('streaks:show', showWindow);
ipcMain.handle('streaks:get-open-at-login', () => (loginItemsSupported ? app.getLoginItemSettings().openAtLogin : null));
ipcMain.handle('streaks:set-open-at-login', (_event, open) => {
  if (!loginItemsSupported) return;
  app.setLoginItemSettings({ openAtLogin: open, openAsHidden: true, args: [HIDDEN_ARG] });
});

app.on('second-instance', showWindow);
app.on('before-quit', () => {
  quitting = true;
});

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    let file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    // Refuse anything that escapes dist/.
    if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 });
    // Client-side routes like /settings have no file: serve the app shell.
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    return net.fetch(pathToFileURL(file).toString());
  });

  if (process.platform === 'darwin' && app.dock) app.dock.setIcon(nativeImage.createFromPath(ICON));

  createWindow(!startedHidden());
  createTray();
  // macOS: clicking the Dock icon brings the window back.
  app.on('activate', showWindow);
});

// The window is only hidden on close, so this fires just when quitting.
app.on('window-all-closed', () => {
  if (quitting || !mac) app.quit();
});
