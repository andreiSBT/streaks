// Electron shell for the desktop app. It serves the static web export in
// ../dist through a custom app:// protocol, so Expo's absolute asset paths
// (/_expo/static/...) resolve and localStorage persists between launches.
// Set STREAKS_DEV_URL (e.g. http://localhost:8081) to load the dev server instead.

const { app, BrowserWindow, nativeImage, nativeTheme, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');

// Name the app (menu bar, dock, and the folder its data is stored in).
app.setName('Streaks');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 480,
    height: 820,
    minWidth: 360,
    minHeight: 500,
    title: 'Streaks',
    icon: ICON,
    // Match the app's background so there's no white flash in dark mode.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#121212' : '#F6F5F2',
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());

  // Open external links in the user's browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadURL(process.env.STREAKS_DEV_URL || 'app://streaks/');
}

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

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
