const {app, BrowserWindow, dialog, ipcMain, screen} = require('electron');
const fs = require('fs/promises');
const path = require('path');
const url = require('url');
const {readPlanner, writePlannerFile, deletePlannerFile, watchPlanner} = require('./vault-files');

let mainWindow;

function createWindow() {
  // Get primary display dimensions
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  // Create window with reasonable defaults
  mainWindow = new BrowserWindow({
    height: height * 0.9,
    width: Math.min(950, width * 0.8),
    backgroundColor: '#1a1a1a',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    frame: true,
    autoHideMenuBar: true
  });

  // Log errors that might occur during window loading
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error('Failed to load:', errorCode, errorDescription);
  });

  // Log console messages from renderer
  mainWindow.webContents.on('console-message', (event, level, message) => {
    console.log(`[Renderer ${level}]: ${message}`);
  });

  let startUrl = url.format({
    pathname: path.join(__dirname, 'dist', 'agile-planner', 'browser', 'index.html'),
    protocol: 'file:',
    slashes: true
  });
  console.log('Loading packaged app from:', startUrl);

  // Load the app and log outcome
  mainWindow.loadURL(startUrl)
    .then(() => console.log('App loaded successfully'))
    .catch(err => console.error('Error loading app:', err));

  // Emitted when the window is closed
  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

const configFile = () => path.join(app.getPath('userData'), 'vaults.json');
const watchers = new Map();

async function loadConfig() {
  try {
    return JSON.parse(await fs.readFile(configFile(), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {vaults: [], active: null};
    throw error;
  }
}

async function pickVault() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Pick the vault this project lives in',
    properties: ['openDirectory', 'createDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
}

async function watchVault(vault) {
  if (watchers.has(vault)) return;
  watchers.set(vault, await watchPlanner(vault, () => mainWindow?.webContents.send('planner:changed', vault)));
}

ipcMain.handle('planner:load-config', () => loadConfig());
ipcMain.handle('planner:save-config', (_event, config) => fs.writeFile(configFile(), JSON.stringify(config, null, 2)));
ipcMain.handle('planner:pick-vault', () => pickVault());
ipcMain.handle('planner:read', (_event, vault) => readPlanner(vault));
ipcMain.handle('planner:write', (_event, vault, relativePath, content) => writePlannerFile(vault, relativePath, content));
ipcMain.handle('planner:delete', (_event, vault, relativePath) => deletePlannerFile(vault, relativePath));
ipcMain.handle('planner:watch', (_event, vault) => watchVault(vault));

app.on('ready', createWindow);

// Quit when all windows are closed
app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
  if (mainWindow === null) createWindow();
});
