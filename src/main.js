const { app, BrowserWindow, ipcMain, shell, dialog, globalShortcut, screen, clipboard, net, Notification } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { inflateSync, gunzipSync } = require('node:zlib');
const { flattenTradeCatalogue, flattenTradeStats } = require('./gear-editor');
const { createCaptureWorker } = require('./capture');
const { createTradeClient, DEFAULT_LEAGUE } = require('./trade');
const { createCastlesClient } = require('./atlas-castles-service');
const { parseItem } = require('./trade-item');
const EquipmentIcons = require('./equipment-icons-data');
const { isWaystoneText } = require('./waystone-parser');
const {
  normalizeGemQueryName,
  buildGemSlugCandidates,
  buildGemSearchUrl,
  extractSearchGemSlugs,
  parsePoe2dbGemHtml
} = require('./gem-tooltip');
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch {}
const { loadBundledRawDataset } = require('./passive-tree-data');
const {
  ASCENDANCY_CLASS,
  decodePobInput,
  parsePoe2BuildZipBuffer,
  parsePoe2BuildJson,
  mergeMobalyticsDocument,
  parseMobalyticsDocument,
  itemToTradeText
} = require('./build-parser');

const trade = createTradeClient((url, options) => net.fetch(url, options), `PoE2-Companion/${app.getVersion()} (desktop trade overlay)`);
const castlesClient = createCastlesClient((url, options) => net.fetch(url, options));
const captureWorker = createCaptureWorker();
const markerSize = 48;
let mainWindow;
let priceOverlay;
let overlayReady;
let waystoneOverlay;
let waystoneOverlayReady;
let captureMarker;
let markerReady;
let markerTimer;
let activeHotkey;
let activeCapture;
let queuedCapture;
let captureRevision = 0;
let generation = 0;
let tradeSession;
let searchController;
let resolveIconsForNames = async () => ({ icons: {}, itemMods: {} });

function settingsPath() { return path.join(app.getPath('userData'), 'settings.json'); }
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { return {}; } }
function saveSettings(update) {
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify({ ...readSettings(), ...update }, null, 2), 'utf8');
}
function resolveLanguageState() {
  const saved = readSettings().language;
  const sysLocale = (app.getSystemLocale?.() || app.getLocale?.() || 'en-US');
  const systemLang = /^tr(?:\b|[-_])/i.test(sysLocale) ? 'tr' : 'en';
  if (saved === 'en' || saved === 'tr') {
    return { language: saved, preference: saved, systemLocale: sysLocale };
  }
  return { language: systemLang, preference: 'auto', systemLocale: sysLocale };
}
function detectDefaultFilterDir() {
  const docs = app.getPath('documents');
  const home = app.getPath('home');
  const candidates = [...new Set([
    path.join(docs, 'My Games', 'Path of Exile 2'),
    path.join(home, 'Documents', 'My Games', 'Path of Exile 2'),
    path.join(home, 'OneDrive', 'Documents', 'My Games', 'Path of Exile 2'),
    path.join(home, 'OneDrive', 'Belgeler', 'My Games', 'Path of Exile 2'),
    path.join(home, 'Belgeler', 'My Games', 'Path of Exile 2')
  ])];
  const withConfig = candidates.find(dir => fs.existsSync(path.join(dir, 'poe2_production_Config.ini')));
  if (withConfig) return withConfig;
  const withFilters = candidates.find(dir => {
    try { return fs.existsSync(dir) && fs.readdirSync(dir).some(f => /\.filter$/i.test(f)); }
    catch { return false; }
  });
  if (withFilters) return withFilters;
  const existing = candidates.find(dir => fs.existsSync(dir));
  return existing || candidates[0];
}
function getFilterDir() {
  const saved = readSettings().filterDir;
  if (saved && fs.existsSync(saved)) return saved;
  return saved || detectDefaultFilterDir();
}
function getFilterFolderInfo() {
  const settings = readSettings();
  const dir = getFilterDir();
  const exists = fs.existsSync(dir);
  let filterFiles = [];
  if (exists) {
    try { filterFiles = fs.readdirSync(dir).filter(f => /\.filter$/i.test(f)).sort(); }
    catch {}
  }
  const hasPoeConfig = exists && fs.existsSync(path.join(dir, 'poe2_production_Config.ini'));
  const isPoe1Folder = /\bPath of Exile\b/i.test(dir) && !/\bPath of Exile 2\b/i.test(dir);
  const isOneDrive = /OneDrive/i.test(dir);
  return {
    dir,
    exists,
    isCustom: Boolean(settings.filterDir),
    hasPoeConfig,
    isPoe1Folder,
    isOneDrive,
    filterFiles,
    filterCount: filterFiles.length
  };
}
function webPreferences() {
  return { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 860, minWidth: 800, minHeight: 620, backgroundColor: '#0B0D0F',
    icon: path.join(__dirname, '..', 'assets', 'brand', 'icon-256.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#E8ECEE',
      height: 36
    },
    title: 'PoE2 Ashmark', webPreferences: webPreferences()
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (process.platform !== 'darwin') app.quit();
  });
}

function createPriceOverlay() {
  const saved = readSettings().overlaySize;
  const width = Number.isFinite(saved?.width) ? Math.max(420, Math.round(saved.width)) : 940;
  const height = Number.isFinite(saved?.height) ? Math.max(360, Math.round(saved.height)) : 740;
  priceOverlay = new BrowserWindow({
    width, height, minWidth: 420, minHeight: 360, show: false, frame: false, transparent: true,
    alwaysOnTop: true, skipTaskbar: true, resizable: true, backgroundColor: '#00000000',
    icon: path.join(__dirname, '..', 'assets', 'brand', 'icon-64.png'),
    title: 'PoE2 Ashmark Trade', webPreferences: webPreferences()
  });
  const window = priceOverlay;
  let resizeTimer;
  window.on('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.isDestroyed()) return;
      const [w, h] = window.getSize();
      saveSettings({ overlaySize: { width: w, height: h } });
    }, 250);
  });
  overlayReady = window.loadFile(path.join(__dirname, 'overlay.html'));
  window.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  window.on('closed', () => { priceOverlay = null; overlayReady = null; });
}

function createWaystoneOverlay() {
  const saved = readSettings().waystoneOverlaySize;
  const width = Number.isFinite(saved?.width) ? Math.max(360, Math.round(saved.width)) : 470;
  const height = Number.isFinite(saved?.height) ? Math.max(420, Math.round(saved.height)) : 610;
  waystoneOverlay = new BrowserWindow({
    width, height, minWidth: 360, minHeight: 420, show: false, frame: false, transparent: true,
    alwaysOnTop: true, skipTaskbar: true, resizable: true, backgroundColor: '#00000000',
    icon: path.join(__dirname, '..', 'assets', 'brand', 'icon-64.png'),
    title: 'PoE2 Ashmark Waystone', webPreferences: webPreferences()
  });
  const window = waystoneOverlay;
  let resizeTimer;
  window.on('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.isDestroyed()) return;
      const [w, h] = window.getSize();
      saveSettings({ waystoneOverlaySize: { width: w, height: h } });
    }, 250);
  });
  waystoneOverlayReady = window.loadFile(path.join(__dirname, 'waystone-overlay.html'));
  window.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform === 'darwin') window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  window.on('closed', () => { waystoneOverlay = null; waystoneOverlayReady = null; });
}

function createCaptureMarker() {
  captureMarker = new BrowserWindow({
    width: markerSize, height: markerSize, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', focusable: false, resizable: false, skipTaskbar: true,
    webPreferences: { sandbox: true, contextIsolation: true }
  });
  captureMarker.setIgnoreMouseEvents(true);
  captureMarker.setAlwaysOnTop(true, 'screen-saver');
  markerReady = captureMarker.loadFile(path.join(__dirname, 'capture-marker.html'));
  markerReady.catch(() => {});
}

async function showCaptureMarker(cursor, revision, moved = false) {
  try {
    await markerReady;
    if (!captureMarker || captureMarker.isDestroyed() || revision !== captureRevision) return;
    await captureMarker.webContents.executeJavaScript(`document.body.classList.toggle('warning', ${moved})`);
  } catch { return; }
  if (captureMarker.isDestroyed() || revision !== captureRevision) return;
  const { x, y, width, height } = screen.getDisplayNearestPoint(cursor).workArea;
  const w = moved ? 276 : markerSize;
  const h = moved ? 44 : markerSize;
  const left = cursor.x - w / 2;
  const top = moved ? cursor.y + 21 : cursor.y - h / 2;
  captureMarker.setBounds({
    x: moved ? Math.max(x, Math.min(left, x + width - w)) : left,
    y: moved ? Math.max(y, Math.min(top, y + height - h)) : top,
    width: w, height: h
  });
  captureMarker.showInactive();
  clearTimeout(markerTimer);
  markerTimer = setTimeout(() => {
    if (!captureMarker.isDestroyed()) captureMarker.hide();
  }, moved ? 1250 : 450);
}

function positionWindowNearCursor(win, cursor) {
  const { x, y, width, height } = screen.getDisplayNearestPoint(cursor).workArea;
  const [currentWidth, currentHeight] = win.getSize();
  const w = Math.min(currentWidth, width);
  const h = Math.min(currentHeight, height);
  const offset = 18;
  const left = cursor.x < x + width / 2 ? x + width - w - offset : x + offset;
  win.setBounds({
    x: Math.max(x, Math.min(left, x + width - w)),
    y: y + Math.min(42, Math.floor((height - h) / 2)),
    width: w, height: h
  });
}

function positionOverlay(cursor) {
  if (priceOverlay && !priceOverlay.isDestroyed()) positionWindowNearCursor(priceOverlay, cursor);
}

async function openOverlay(raw, cursor, error, focus = true, forceTrade = false) {
  const token = ++generation;
  tradeSession = null;
  searchController?.abort();

  if (!forceTrade && raw && isWaystoneText(raw)) {
    if (priceOverlay && !priceOverlay.isDestroyed()) priceOverlay.hide();
    if (!waystoneOverlay || waystoneOverlay.isDestroyed()) createWaystoneOverlay();
    await waystoneOverlayReady;
    if (token !== generation) return;
    positionWindowNearCursor(waystoneOverlay, cursor);
    waystoneOverlay.webContents.send('waystone-overlay:state', { token, raw, error });
    if (focus) waystoneOverlay.show();
    else waystoneOverlay.showInactive();
    waystoneOverlay.moveTop();
    if (focus) waystoneOverlay.focus();
    return;
  }

  if (waystoneOverlay && !waystoneOverlay.isDestroyed()) waystoneOverlay.hide();
  if (!priceOverlay || priceOverlay.isDestroyed()) createPriceOverlay();
  await overlayReady;
  if (token !== generation) return;
  positionOverlay(cursor);
  priceOverlay.webContents.send('overlay:state', { token, loading: Boolean(raw), error, raw });
  if (focus) priceOverlay.show();
  else priceOverlay.showInactive();
  priceOverlay.moveTop();
  if (focus) priceOverlay.focus();
  if (!raw) return;
  prepareOverlay(raw, token);
}

async function prepareOverlay(raw, token) {
  try {
    const league = readSettings().league || DEFAULT_LEAGUE;
    const item = await trade.prepare(raw, league);
    if (token !== generation || !priceOverlay) return;
    tradeSession = { token, item, raw };
    priceOverlay.webContents.send('overlay:state', { token, item, raw });
    if (mainWindow && !mainWindow.isDestroyed()) {
      const title = item.rarity === 'unique' && item.name ? item.name : (item.type || item.name || 'Item');
      const assetKey = item.rarity === 'unique' && item.name ? item.name : item.type;
      resolveIconsForNames(assetKey ? [{ name: assetKey, kind: item.rarity === 'unique' ? 'unique' : 'item' }] : [])
        .then(({ icons }) => {
          const icon = (assetKey && icons?.[assetKey.toLowerCase()]) || '';
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('market:history-record', {
              raw,
              title,
              baseType: item.type || '',
              rarity: item.rarity || 'rare',
              itemClass: item.itemClass || '',
              league,
              icon,
              mods: (item.stats || []).map(s => s.text).filter(Boolean).slice(0, 6),
              updatedAt: Date.now()
            });
          }
        })
        .catch(() => {});
    }
  } catch (err) {
    if (token === generation && priceOverlay) priceOverlay.webContents.send('overlay:state', { token, error: 'Item text · ' + err.message, raw });
  }
}

function scanHoveredItem() {
  const cursor = screen.getCursorScreenPoint();
  const last = queuedCapture || activeCapture;
  if (last && last.revision === captureRevision && last.cursor.x === cursor.x && last.cursor.y === cursor.y) return;
  queuedCapture = { cursor, revision: ++captureRevision };
  if (!activeCapture) runCapture();
}

async function runCapture() {
  const request = queuedCapture;
  queuedCapture = null;
  activeCapture = request;
  const { cursor, revision } = request;
  try {
    const result = await captureWorker.capture(screen.dipToScreenPoint(cursor), () => {
      if (revision === captureRevision) showCaptureMarker(cursor, revision);
    });
    if (revision !== captureRevision || result === 'outside') return;
    if (result.startsWith('item ')) {
      await openOverlay(Buffer.from(result.slice(5), 'base64').toString('utf8'), cursor, undefined, false);
      return;
    }
    if (result === 'moved') {
      showCaptureMarker(cursor, revision, true);
      return;
    }
    const messages = {
      held: 'Release the mouse button or modifier, keep the pointer on the item and try again.',
      empty: 'PoE 2 did not copy item text. Hover over an inventory item with the game language set to English.'
    };
    await openOverlay('', cursor, 'Capture · ' + (messages[result] || 'Automatic copy failed. Copy the item with Ctrl+C or try the shortcut again.'), false);
  } catch {
    if (revision === captureRevision) await openOverlay('', cursor, 'Capture · The Windows copy helper did not respond. Try the shortcut again.', false);
  } finally {
    activeCapture = null;
    if (queuedCapture) runCapture();
  }
}

function registerPriceHotkey() {
  if (process.platform !== 'win32') return;
  for (const [accelerator, label] of [['Control+D', 'Ctrl+D'], ['Control+Shift+D', 'Ctrl+Shift+D']]) {
    if (globalShortcut.register(accelerator, scanHoveredItem)) {
      activeHotkey = label;
      return;
    }
  }
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    createCaptureMarker();
    captureWorker.warm().catch(() => {});
    registerPriceHotkey();
  }
  createPriceOverlay();
  overlayReady.catch(() => {});
  createWaystoneOverlay();
  waystoneOverlayReady.catch(() => {});
  trade.warm();
  createWindow();
  ipcMain.handle('filter:get-folder', getFilterDir);
  ipcMain.handle('filter:get-folder-info', getFilterFolderInfo);
  ipcMain.handle('filter:reset-folder', () => {
    const cur = readSettings();
    delete cur.filterDir;
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(cur, null, 2), 'utf8');
    return getFilterFolderInfo();
  });
  ipcMain.handle('filter:choose-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Select PoE 2 filter folder', defaultPath: getFilterDir(), properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths[0]) return { canceled: true, ...getFilterFolderInfo() };
    const dir = result.filePaths[0];
    saveSettings({ filterDir: dir });
    return { canceled: false, ...getFilterFolderInfo() };
  });
  ipcMain.handle('filter:get-base', () => fs.readFileSync(path.join(__dirname, '..', 'assets', 'ALPER_V3_9_Conquerors.filter'), 'utf8'));
  const findMissingCustomSounds = (dir, content) => {
    const missing = [];
    const seen = new Set();
    const lines = String(content || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^\s*CustomAlertSound(?:Optional)?\s+"([^"]+)"/i);
      if (!m) continue;
      const rel = m[1].trim();
      if (!rel || seen.has(rel)) continue;
      seen.add(rel);
      const resolved = path.isAbsolute(rel) ? rel : path.join(dir, rel);
      if (!fs.existsSync(resolved)) missing.push({ path: rel, line: i + 1 });
    }
    return missing;
  };
  const safeFilterName = raw => {
    const cleaned = String(raw || 'PoE2-Companion')
      .replace(/\.filter$/i, '')
      .replace(/\.\./g, '-')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned;
  };
  ipcMain.handle('filter:install', (_event, payload = {}) => {
    const name = safeFilterName(payload.name);
    if (!name) throw new Error('Filter name cannot be empty.');
    const content = String(payload.content || '');
    if (!content.trim()) throw new Error('Filter content cannot be empty.');
    const dir = getFilterDir();
    if (/\bPath of Exile\b/i.test(dir) && !/\bPath of Exile 2\b/i.test(dir) && !payload.allowPoe1) {
      throw new Error('Selected folder belongs to Path of Exile 1. Choose "Documents/My Games/Path of Exile 2".');
    }
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${name}.filter`);
    let backupPath = '';
    if (fs.existsSync(filePath)) {
      backupPath = `${filePath}.bak`;
      try { fs.copyFileSync(filePath, backupPath); } catch {}
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
    const readBack = fs.readFileSync(filePath, 'utf8');
    if (!readBack || readBack.length !== content.length) {
      throw new Error('Filter verification failed after writing to disk.');
    }
    const missingSounds = findMissingCustomSounds(dir, readBack);
    return {
      filePath,
      backupPath,
      verifiedSize: Buffer.byteLength(readBack, 'utf8'),
      lineCount: readBack.split(/\r?\n/).length,
      missingSounds,
      isOneDrive: /OneDrive/i.test(dir)
    };
  });
  ipcMain.handle('filter:export-as', async (_event, payload = {}) => {
    const name = safeFilterName(payload.name || 'PoE2-Companion');
    const content = String(payload.content || '');
    if (!content.trim()) throw new Error('Filter content cannot be empty.');
    const ext = payload.extension === 'json' ? 'json' : 'filter';
    const result = await dialog.showSaveDialog(mainWindow, {
      title: ext === 'json' ? 'Export Companion Filter Profile' : 'Export PoE 2 Filter File',
      defaultPath: path.join(getFilterDir(), `${name}.${ext}`),
      filters: ext === 'json'
        ? [{ name: 'Filter Profile JSON', extensions: ['json'] }]
        : [{ name: 'Path of Exile 2 Filter', extensions: ['filter'] }]
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    fs.writeFileSync(result.filePath, content, 'utf8');
    const readBack = fs.readFileSync(result.filePath, 'utf8');
    return {
      canceled: false,
      filePath: result.filePath,
      verifiedSize: Buffer.byteLength(readBack, 'utf8')
    };
  });
  ipcMain.handle('filter:import-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Filter or Profile',
      defaultPath: getFilterDir(),
      properties: ['openFile'],
      filters: [
        { name: 'PoE 2 Filters & Profiles', extensions: ['filter', 'json'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (result.canceled || !result.filePaths?.[0]) return { canceled: true };
    const filePath = result.filePaths[0];
    const content = fs.readFileSync(filePath, 'utf8');
    return { canceled: false, filePath, fileName: path.basename(filePath), content };
  });
  ipcMain.handle('filter:choose-sound', async () => {
    const dir = getFilterDir();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Custom Alert Sound (.mp3, .wav, .ogg)',
      defaultPath: dir,
      properties: ['openFile'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg'] }]
    });
    if (result.canceled || !result.filePaths?.[0]) return { canceled: true };
    const srcPath = result.filePaths[0];
    const baseName = path.basename(srcPath);
    fs.mkdirSync(dir, { recursive: true });
    const destPath = path.join(dir, baseName);
    let copied = false;
    if (path.resolve(srcPath).toLowerCase() !== path.resolve(destPath).toLowerCase()) {
      fs.copyFileSync(srcPath, destPath);
      copied = true;
    }
    return { canceled: false, fileName: baseName, relativePath: baseName, sourcePath: srcPath, destPath, copied };
  });
  ipcMain.handle('filter:validate-sound-paths', (_event, payload = {}) => {
    const dir = getFilterDir();
    return { dir, missingSounds: findMissingCustomSounds(dir, String(payload.content || '')) };
  });
  ipcMain.handle('filter:open-folder', async () => {
    const dir = getFilterDir();
    fs.mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
    return dir;
  });
  function parseBuildFromSlug(url) {
    const clean = url.split('?')[0].split('#')[0].replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    const rawSlug = parts[parts.length - 1] || '';
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawSlug);
    const words = isUuid ? '' : rawSlug.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
    let className = '';
    let ascendancy = '';
    if (words) {
      for (const [asc, cls] of Object.entries(ASCENDANCY_CLASS)) {
        if (new RegExp(`\\b${asc}\\b`, 'i').test(words)) {
          ascendancy = asc.replace(/\b\w/g, c => c.toUpperCase());
          className = cls;
          break;
        }
      }
    }
    return { title: words || 'PoE 2 Build', className, ascendancy };
  }

  async function fetchPageWithBrowser(url) {
    const win = new BrowserWindow({
      show: false, width: 1280, height: 800,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
    });
    const ses = win.webContents.session;
    let resolveDownload = null;
    const downloadPromise = new Promise(resolve => { resolveDownload = resolve; });
    const onDownload = (_ev, item) => {
      const tmpFile = path.join(app.getPath('temp'), `poe2c_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`);
      try {
        item.setSavePath(tmpFile);
        item.once('done', (_doneEv, state) => {
          if (state === 'completed') {
            try {
              const buffer = fs.readFileSync(tmpFile);
              fs.unlinkSync(tmpFile);
              resolveDownload?.({ fileName: item.getFilename(), buffer });
              resolveDownload = null;
              return;
            } catch {}
          }
          try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch {}
          resolveDownload?.(null);
          resolveDownload = null;
        });
      } catch {
        resolveDownload?.(null);
        resolveDownload = null;
      }
    };
    ses.on('will-download', onDownload);
    try {
      await new Promise((resolve, reject) => {
        let settled = false;
        let domReadyTimer = null;
        const finish = err => {
          if (settled) return;
          settled = true;
          clearTimeout(hardTimer);
          clearTimeout(domReadyTimer);
          if (err) reject(err);
          else resolve();
        };
        const hardTimer = setTimeout(() => finish(null), 10000);
        win.webContents.once('dom-ready', () => {
          // Allow React/SPA hydration without hanging forever on slow third-party ad scripts
          domReadyTimer = setTimeout(() => finish(null), 2500);
        });
        win.webContents.once('did-fail-load', (_ev, code, desc, _url, isMainFrame) => {
          if (isMainFrame && code !== -3) finish(new Error(desc || `Load error ${code}`));
        });
        const nativeUa = String(win.webContents.userAgent || '').replace(/\s*(?:Electron|poe2-companion|poe2-ashmark)\/[^\s]+/gi, '').trim();
        win.loadURL(url, nativeUa ? { userAgent: nativeUa } : undefined)
          .then(() => finish(null))
          .catch(err => {
            // ERR_ABORTED (-3) or timeout after dom-ready should not discard hydrated SPA content
            if (/ERR_ABORTED|-3/i.test(String(err?.message || ''))) return;
            finish(err);
          });
      });
      for (let i = 0; i < 18; i++) {
        await new Promise(r => setTimeout(r, 450));
        const probe = await win.webContents.executeJavaScript(`((pollIdx) => {
          const title = document.title || '';
          const h1 = document.querySelector('h1')?.innerText?.trim() || '';
          const blocked = /just a moment|attention required|verify you are human|checking your browser/i.test(title);
          const hasExportBtn = [...document.querySelectorAll('button, a')].some(el => /Download Build File|IMPORT CODE FOR PATH OF BUILDING|Copy PoB(?: code)?|Export PoB|Build Planner/i.test(el.innerText || ''));
          const imgCount = document.querySelectorAll('img[src*="poecdn.com"], img[src*="cdn.mobalytics.gg"]').length;
          const isNinja = /poe2?\\.ninja/i.test(location.hostname);
          const ready = Boolean(h1) && (isNinja ? (hasExportBtn && (imgCount >= 2 || pollIdx >= 4)) : (hasExportBtn || (pollIdx >= 5 && imgCount > 4)));
          return { blocked, ready };
        })(${i})`).catch(() => ({ blocked: false, ready: false }));
        if (probe.blocked) {
          return { blocked: true, h1: '', title: '', body: '', activeVariantName: '', pobCode: '', iconMap: {}, buildFile: null };
        }
        if (probe.ready) break;
      }
      const extractMobalyticsDomData = async () => {
        const h1 = document.querySelector('h1')?.innerText?.trim() || '';
        const title = document.title || '';
        const body = (document.body?.innerText || '').slice(0, 6000);
        const activeTab = document.querySelector('[role="tab"][aria-selected="true"], button[aria-selected="true"]');
        const activeVariantName = (activeTab?.innerText || '').split('\n')[0].trim();
        const iconMap = {};
        for (const img of document.querySelectorAll('img[src*="poecdn.com"], img[src*="cdn.mobalytics.gg"]')) {
          const src = img.src;
          if (!/2DItems|SkillIcons/i.test(src) || /\/passives\//i.test(src)) continue;
          const rawAlt = (img.alt || img.title || '').trim();
          const nearTxt = (img.closest('a,button,div')?.innerText || '').split('\n')[0].trim();
          const rawLabel = (rawAlt && !/^(?:item|presentation|icon|image|avatar)$/i.test(rawAlt))
            ? rawAlt
            : (nearTxt && !/^(?:item|presentation)$/i.test(nearTxt) ? nearTxt : '');
          const label = rawLabel.replace(/[-_]+/g, ' ').replace(/\s*\[Lv\d+\]/i, '').trim().toLowerCase();
          if (label && label.length < 60 && !iconMap[label]) iconMap[label] = src;
          const fileStem = (src.split('/').pop() || '').replace(/\.(?:webp|png|jpg|jpeg|avif)(?:\?.*)?$/i, '').replace(/SupportGem$|Support$|Skill$/i, '');
          const looseStem = fileStem.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          if (looseStem && looseStem.length >= 4 && !/^(?:image|icon|item|default|empty|slot)/.test(looseStem) && !iconMap[looseStem]) {
            iconMap[looseStem] = src;
          }
        }
        let pobCode = '';
        const isPobString = txt => /^eNr[A-Za-z0-9+/_=-]{40,}$/.test(String(txt || '').trim());
        const extractPobFromResponseText = txt => {
          const raw = String(txt || '').trim();
          if (isPobString(raw)) return raw;
          if (raw.startsWith('{')) {
            try {
              const obj = JSON.parse(raw);
              const cand = obj?.export || obj?.code || obj?.pob || obj?.data || '';
              if (isPobString(cand)) return String(cand).trim();
            } catch {}
          }
          return '';
        };
        const inputs = [...document.querySelectorAll('input, textarea')];
        for (const el of inputs) {
          if (isPobString(el.value)) { pobCode = el.value.trim(); break; }
        }
        if (!pobCode) {
          // Hook fetch & clipboard.writeText before triggering PoB export (poe.ninja fetches /pob-export JSON & writes to clipboard)
          window.__poeCapturedPob = '';
          if (!window.__poeHooksInstalled) {
            window.__poeHooksInstalled = true;
            const origFetch = window.fetch;
            window.fetch = async (...args) => {
              const res = await origFetch(...args);
              try {
                const cloned = res.clone();
                const txt = await cloned.text();
                const hit = extractPobFromResponseText(txt);
                if (hit) window.__poeCapturedPob = hit;
              } catch {}
              return res;
            };
            if (navigator.clipboard) {
              try {
                Object.defineProperty(navigator.clipboard, 'writeText', {
                  configurable: true,
                  value: async val => {
                    const hit = extractPobFromResponseText(val);
                    if (hit) window.__poeCapturedPob = hit;
                  }
                });
              } catch {}
            }
          }
          const btn = [...document.querySelectorAll('button, a')].find(el =>
            /IMPORT CODE FOR PATH OF BUILDING|Copy PoB(?: code)?|Export PoB/i.test((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || ''))
          );
          if (btn) {
            btn.click();
            for (let poll = 0; poll < 25; poll++) {
              await new Promise(r => setTimeout(r, 200));
              if (isPobString(window.__poeCapturedPob)) {
                pobCode = window.__poeCapturedPob.trim();
                break;
              }
              for (const el of document.querySelectorAll('input, textarea')) {
                if (isPobString(el.value)) { pobCode = el.value.trim(); break; }
              }
              if (pobCode) break;
            }
          }
        }
        let mobaDocStr = '';
        try {
          const anchor = document.querySelector('input[value^="set"], h1');
          const fk = anchor ? Object.keys(anchor).find(k => k.startsWith('__reactFiber')) : '';
          let cur = fk ? anchor[fk] : null;
          for (let i = 0; i < 35 && cur; i++, cur = cur.return) {
            const doc = cur.memoizedProps?.documentState?.document;
            if (doc?.data?.buildVariants?.values?.length) {
              const seen = new WeakSet();
              mobaDocStr = JSON.stringify({
                tags: doc.tags,
                seo: doc.seo,
                data: doc.data,
                content: (doc.content || []).filter(w => w?.__typename === 'NgfDocumentCmWidgetContentVariantsV1')
              }, (_k, v) => {
                if (typeof v === 'object' && v !== null) {
                  if (seen.has(v)) return undefined;
                  seen.add(v);
                }
                return v;
              });
              break;
            }
          }
        } catch {}
        let clickedDownload = false;
        if (!pobCode) {
          const dlBtn = [...document.querySelectorAll('button, a')].find(el => /Download Build File/i.test(el.innerText || ''));
          if (dlBtn) {
            dlBtn.click();
            clickedDownload = true;
            await new Promise(r => setTimeout(r, 900));
            const dialogBtn = [...document.querySelectorAll('[role="dialog"] button, [role="dialog"] a')]
              .find(el => /Download Build File/i.test(el.innerText || ''));
            if (dialogBtn) dialogBtn.click();
          } else {
            const ninjaPlannerBtn = [...document.querySelectorAll('button, a')].find(el =>
              /^Build Planner$/i.test((el.innerText || '').trim()) || /Export Build Planner file/i.test(el.getAttribute('aria-label') || '')
            );
            if (ninjaPlannerBtn) {
              ninjaPlannerBtn.click();
              await new Promise(r => setTimeout(r, 700));
              const ninjaDlBtn = [...document.querySelectorAll('[role="dialog"] button, button, a')]
                .find(el => /Download \.build/i.test(el.innerText || ''));
              if (ninjaDlBtn) {
                ninjaDlBtn.click();
                clickedDownload = true;
              }
            }
          }
        }
        return { h1, title, body, activeVariantName, pobCode, iconMap, mobaDocStr, clickedDownload };
      };
      const data = await win.webContents.executeJavaScript(`(${extractMobalyticsDomData.toString()})()`);
      let mobaDoc = null;
      if (data.mobaDocStr) {
        try { mobaDoc = JSON.parse(data.mobaDocStr); } catch {}
      }
      let buildFile = null;
      if (data.clickedDownload) {
        buildFile = await Promise.race([
          downloadPromise,
          new Promise(resolve => setTimeout(() => resolve(null), 6500))
        ]);
      }
      return { ...data, mobaDocStr: undefined, mobaDoc, buildFile };
    } finally {
      ses.removeListener('will-download', onDownload);
      if (!win.isDestroyed()) win.destroy();
    }
  }

  const poe2dbCache = new Map();
  async function resolvePoe2dbEntry(name, kind = 'any') {
    const clean = String(name || '').trim();
    if (!clean) return { icon: '', mods: [] };
    const cacheKey = `${kind}:${clean.toLowerCase()}`;
    if (poe2dbCache.has(cacheKey)) return poe2dbCache.get(cacheKey);
    const preIcon = ['unique', 'base', 'item', 'equipment', 'any'].includes(kind)
      ? EquipmentIcons.findItemIcon(clean, kind === 'unique' ? 'unique' : '')
      : '';
    if (preIcon && kind !== 'unique') {
      const fast = { icon: preIcon, mods: [] };
      poe2dbCache.set(cacheKey, fast);
      return fast;
    }

    if (kind === 'gem') {
      try {
        const res = await resolveGemTooltip(clean, 'skill');
        const out = { icon: res?.ok && res.gem?.icon ? res.gem.icon : '', mods: [] };
        if (out.icon) poe2dbCache.set(cacheKey, out);
        return out;
      } catch {
        return { icon: '', mods: [] };
      }
    }

    const noQuotes = clean.replace(/['’`]/g, '');
    const slugs = [...new Set([
      encodeURIComponent(noQuotes.replace(/\s+/g, '_')),
      encodeURIComponent(clean.replace(/\s+/g, '_'))
    ])];

    const isItemKind = ['unique', 'base', 'item', 'equipment'].includes(kind);
    const isRejectedItemAsset = url => {
      const u = String(url || '');
      if (!u) return true;
      if (isItemKind) {
        if (/\/(?:SkillIcons|passives|minimap|uiimages|endgamemaps)\//i.test(u)) return true;
        if (/endgamemap\d|soulcoressocketfilled|runesocketfilled/i.test(u)) return true;
        if (!/flask|charm/i.test(clean) && /\/(?:Currency|TormentedSpiritSocketables|SoulCores|Runes)\//i.test(u)) return true;
      }
      return false;
    };

    const extractFromHtml = html => {
      const boxMatches = [...html.matchAll(/<div\s+class="itemboximage"[\s\S]*?<img[^>]+(?:src|data-src)="(https?:\/\/[^"]+)"/gi)].map(m => m[1]);
      const boxImg = boxMatches.find(u => !isRejectedItemAsset(u) && (!isItemKind || /\/2[dD][iI]tems\//i.test(u))) || '';
      const popupStart = html.indexOf('newItemPopup');
      const popupSlice = popupStart >= 0 ? html.slice(popupStart, Math.min(html.length, popupStart + 18000)) : html;
      const scanSlices = [popupSlice, html];
      let icon = boxImg;
      for (const slice of scanSlices) {
        if (icon) break;
        const imgs = [...slice.matchAll(/<img[^>]+(?:src|data-src)="(https:\/\/cdn\.poe2db\.tw\/image\/(?:Art|art)\/[^"]+)"/gi)].map(m => m[1]);
        if (kind === 'unique') {
          icon = imgs.find(u => /\/2[dD][iI]tems\/.*Uniques/i.test(u) && !isRejectedItemAsset(u))
            || imgs.find(u => /\/2[dD][iI]tems\/(?!Currency\/|DistilledEmotions\/)/i.test(u) && !isRejectedItemAsset(u))
            || '';
        } else if (kind === 'augment') {
          icon = imgs.find(u => /\/2[dD][iI]tems\/.*(?:Rune|SoulCore|Idol|Socketable|Currency)/i.test(u))
            || imgs.find(u => /\/2[dD][iI]tems\//i.test(u) && !/endgamemap/i.test(u))
            || '';
        } else if (kind === 'base' || kind === 'item' || kind === 'equipment') {
          icon = imgs.find(u => /\/2[dD][iI]tems\/.*Basetypes/i.test(u) && !isRejectedItemAsset(u))
            || imgs.find(u => /\/2[dD][iI]tems\/(?!Currency\/|DistilledEmotions\/)/i.test(u) && !isRejectedItemAsset(u))
            || '';
        } else {
          icon = imgs.find(u => /\/2[dD][iI]tems\/(?!Currency\/|DistilledEmotions\/)/i.test(u) && !isRejectedItemAsset(u))
            || imgs.find(u => /\/2[dD][aA]rt\/[sS]kill[iI]cons\/(?!passives\/)/i.test(u) && !isRejectedItemAsset(u))
            || '';
        }
      }
      if (isRejectedItemAsset(icon)) icon = '';
      const mods = kind === 'unique'
        ? [...popupSlice.matchAll(/<div\s+class="[^"]*\b(?:implicitMod|explicitMod)\b[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)]
            .filter(m => !/class="[^"]*secondary\s+collapse/i.test(m[1]))
            .map(m => m[1]
              .replace(/<span[^>]*class="[^"]*ndash[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '–')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim())
            .filter(Boolean)
            .slice(0, 12)
        : [];
      return { icon, mods };
    };

    try {
      for (const slug of slugs) {
        const res = await net.fetch(`https://poe2db.tw/us/${slug}`, {
          headers: { 'User-Agent': `PoE2-Companion/${app.getVersion()}` },
          signal: AbortSignal.timeout(5000)
        });
        if (!res.ok) continue;
        const html = await res.text();
        const extracted = extractFromHtml(html);
        if (extracted.icon || extracted.mods.length) {
          poe2dbCache.set(cacheKey, extracted);
          return extracted;
        }
      }
      const searchUrl = buildGemSearchUrl(clean);
      if (searchUrl) {
        const sr = await net.fetch(searchUrl, {
          headers: { 'User-Agent': `PoE2-Companion/${app.getVersion()}` },
          signal: AbortSignal.timeout(5000)
        });
        if (sr.ok) {
          const sHtml = await sr.text();
          // Only extract directly if PoE2DB redirected to a specific item page; never extract navbar icons from /us/search
          if (sr.url && !/\/us\/search\b/i.test(sr.url)) {
            const direct = extractFromHtml(sHtml);
            if (direct.icon || direct.mods.length) {
              poe2dbCache.set(cacheKey, direct);
              return direct;
            }
          }
          const topSlugs = extractSearchGemSlugs(sHtml, clean, 2);
          for (const ts of topSlugs) {
            const r2 = await net.fetch(`https://poe2db.tw/us/${ts}`, {
              headers: { 'User-Agent': `PoE2-Companion/${app.getVersion()}` },
              signal: AbortSignal.timeout(4500)
            });
            if (!r2.ok) continue;
            const ext2 = extractFromHtml(await r2.text());
            if (ext2.icon || ext2.mods.length) {
              poe2dbCache.set(cacheKey, ext2);
              return ext2;
            }
          }
        }
      }
      return preIcon ? { icon: preIcon, mods: [] } : { icon: '', mods: [] };
    } catch {
      return preIcon ? { icon: preIcon, mods: [] } : { icon: '', mods: [] };
    }
  }

  function isValidResolvedIcon(url) {
    return typeof url === 'string'
      && Boolean(url.trim())
      && !/\/(?:passives|minimap|uiimages|endgamemaps)\/|endgamemap\d|soulcoressocketfilled|runesocketfilled/i.test(url);
  }

  function sanitizeBuildIconMap(rawMap) {
    const out = {};
    for (const [k, v] of Object.entries(rawMap || {})) {
      if (isValidResolvedIcon(v)) out[k] = v;
    }
    return out;
  }

  function collectBuildAssetQueries(pob) {
    const queries = [];
    const existing = pob.iconMap || {};
    const hasIcon = name => {
      const k = String(name || '').trim().toLowerCase();
      return Boolean(k && isValidResolvedIcon(existing[k]));
    };
    const queueItem = it => {
      if (!it) return;
      if (it.rarity === 'unique' && it.name) {
        if (!hasIcon(it.name) || !it.mods?.length) queries.push({ name: it.name, kind: 'unique' });
      } else if (it.baseType && !hasIcon(it.baseType)) {
        queries.push({ name: it.baseType, kind: 'base' });
      }
      for (const r of (it.runes || [])) {
        if (r && !hasIcon(r)) queries.push({ name: r, kind: 'augment' });
      }
      for (const aug of (it.socketedAugments || [])) {
        if (aug?.name && !hasIcon(aug.name)) queries.push({ name: aug.name, kind: 'augment' });
      }
    };
    for (const eqSet of (pob.equipmentSets || [])) {
      for (const it of Object.values(eqSet.primary || {})) queueItem(it);
      for (const ws of (eqSet.weaponSets || [])) for (const it of Object.values(ws.slots || {})) queueItem(it);
      for (const it of (eqSet.utility || [])) queueItem(it);
    }
    for (const it of (pob.jewels || [])) queueItem(it);
    for (const line of (pob.skills || '').split(/\r?\n/)) {
      for (const part of line.replace(/^\[(?:Ana|Main|Spirit)\]\s*/i, '').replace(/\s*\[Lv\d+\]/gi, '').split(/\s*\+\s*/)) {
        const g = normalizeGemQueryName(part);
        if (g && !knownGemIconKeys.has(g.toLowerCase()) && !hasIcon(g)) {
          queries.push({ name: g, kind: 'gem' });
        }
      }
    }
    return queries;
  }

  function applyResolvedUniqueMods(pob, itemMods) {
    const patch = it => {
      if (!it || it.rarity !== 'unique' || it.mods?.length) return;
      const k = String(it.name || '').trim().toLowerCase();
      if (k && itemMods[k]?.length) {
        it.modifiers = { ...(it.modifiers || {}), explicit: itemMods[k] };
        it.mods = itemMods[k];
      }
    };
    for (const eqSet of (pob.equipmentSets || [])) {
      for (const it of Object.values(eqSet.primary || {})) patch(it);
      for (const ws of (eqSet.weaponSets || [])) for (const it of Object.values(ws.slots || {})) patch(it);
      for (const it of (eqSet.utility || [])) patch(it);
    }
    for (const it of (pob.jewels || [])) patch(it);
    for (const it of (pob.gearItems || [])) patch(it);
  }

  resolveIconsForNames = async function resolveIconsForNames(names) {
    const entries = (names || []).map(entry => typeof entry === 'string' ? { name: entry, kind: 'any' } : entry)
      .filter(e => e?.name && String(e.name).trim());
    const seen = new Set();
    const unique = entries.filter(e => {
      const k = `${e.kind || 'any'}:${String(e.name).trim().toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 90);
    const icons = {};
    const itemMods = {};
    for (let i = 0; i < unique.length; i += 6) {
      const chunk = unique.slice(i, i + 6);
      await Promise.all(chunk.map(async ({ name, kind }) => {
        const { icon, mods } = await resolvePoe2dbEntry(name, kind || 'any');
        const k = String(name).trim().toLowerCase();
        if (icon) icons[k] = icon;
        if (mods?.length) itemMods[k] = mods;
      }));
    }
    return { icons, itemMods };
  }

  let cachedTreeDataset = null;
  ipcMain.handle('passive:get-tree-data', () => {
    if (!cachedTreeDataset) cachedTreeDataset = loadBundledRawDataset();
    return cachedTreeDataset;
  });

  const passiveIconCacheDir = path.join(app.getPath('userData'), 'passive-icon-cache');
  const passiveIconUrlMap = new Map();
  const inFlightIconFetches = new Map();
  ipcMain.handle('passive:resolve-icons', async (_event, rawPaths) => {
    const list = [...new Set((Array.isArray(rawPaths) ? rawPaths : [])
      .map(p => String(p || '').trim().replace(/\\/g, '/'))
      .filter(p => /^Art\/[A-Za-z0-9_\/-]+\.(?:dds|webp|png)$/i.test(p))
    )].slice(0, 600);
    const out = {};
    if (!list.length) return out;
    fs.mkdirSync(passiveIconCacheDir, { recursive: true });
    const missing = [];
    for (const rawPath of list) {
      if (passiveIconUrlMap.has(rawPath)) {
        out[rawPath] = passiveIconUrlMap.get(rawPath);
        continue;
      }
      const key = crypto.createHash('sha1').update(rawPath.toLowerCase()).digest('hex');
      const localFile = path.join(passiveIconCacheDir, `${key}.webp`);
      if (fs.existsSync(localFile) && fs.statSync(localFile).size > 100) {
        const url = pathToFileURL(localFile).href;
        passiveIconUrlMap.set(rawPath, url);
        out[rawPath] = url;
      } else if (missing.length < 120) {
        missing.push({ rawPath, localFile });
      }
    }
    const resolveOneRemote = ({ rawPath, localFile }) => {
      if (inFlightIconFetches.has(rawPath)) return inFlightIconFetches.get(rawPath);
      const task = (async () => {
        const webpPath = rawPath.replace(/\.dds$/i, '.webp');
        for (const cdnUrl of [
          `https://cdn.poe2db.tw/image/${webpPath}`,
          `https://cdn.mobalytics.gg/assets/poe-2/images/game/${webpPath}`
        ]) {
          try {
            const res = await net.fetch(cdnUrl, {
              headers: { 'User-Agent': 'PoE2-Companion/0.8.1' },
              signal: AbortSignal.timeout(2400)
            });
            if (!res.ok) continue;
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 100) continue;
            fs.writeFileSync(localFile, buf);
            const fileUrl = pathToFileURL(localFile).href;
            passiveIconUrlMap.set(rawPath, fileUrl);
            out[rawPath] = fileUrl;
            return;
          } catch {}
        }
      })().finally(() => inFlightIconFetches.delete(rawPath));
      inFlightIconFetches.set(rawPath, task);
      return task;
    };
    for (let i = 0; i < missing.length; i += 16) {
      await Promise.all(missing.slice(i, i + 16).map(resolveOneRemote));
    }
    return out;
  });
  ipcMain.handle('build:item-to-trade', (_event, item) => itemToTradeText(item));
  ipcMain.handle('build:resolve-icons', (_event, names) => resolveIconsForNames(names));
  let cachedCatalogueFlat = null;
  ipcMain.handle('build:get-catalogue-items', () => {
    if (cachedCatalogueFlat) return cachedCatalogueFlat;
    try {
      const gzPath = path.join(__dirname, '..', 'assets', 'trade-items.json.gz');
      const rawCats = JSON.parse(gunzipSync(fs.readFileSync(gzPath)).toString('utf8'));
      cachedCatalogueFlat = flattenTradeCatalogue(rawCats);
    } catch {
      cachedCatalogueFlat = [];
    }
    return cachedCatalogueFlat;
  });
  let cachedTradeStatsFlat = null;
  ipcMain.handle('build:get-catalogue-stats', () => {
    if (cachedTradeStatsFlat) return cachedTradeStatsFlat;
    try {
      const gzPath = path.join(__dirname, '..', 'assets', 'trade-stats.json.gz');
      const rawStats = JSON.parse(gunzipSync(fs.readFileSync(gzPath)).toString('utf8'));
      cachedTradeStatsFlat = flattenTradeStats(rawStats);
    } catch {
      cachedTradeStatsFlat = [];
    }
    return cachedTradeStatsFlat;
  });
  const knownGemIconKeys = new Set();
  try {
    const rawIcons = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'gem-icons.json'), 'utf8'));
    for (const k of Object.keys(rawIcons || {})) {
      if (k && !/^\[dnt/i.test(k)) knownGemIconKeys.add(k.toLowerCase());
    }
  } catch {}
  const gemTooltipCacheFile = path.join(app.getPath('userData'), 'gem-tooltip-cache-v2.json');
  const gemTooltipCache = new Map();
  const gemTooltipInFlight = new Map();
  try {
    if (fs.existsSync(gemTooltipCacheFile)) {
      const saved = JSON.parse(fs.readFileSync(gemTooltipCacheFile, 'utf8'));
      for (const [k, v] of Object.entries(saved || {})) {
        if (v && typeof v === 'object' && v.name) gemTooltipCache.set(k, v);
      }
    }
  } catch {}
  let gemCacheSaveTimer = null;
  function scheduleGemCacheSave() {
    if (gemCacheSaveTimer) return;
    gemCacheSaveTimer = setTimeout(() => {
      gemCacheSaveTimer = null;
      try {
        fs.writeFileSync(gemTooltipCacheFile, JSON.stringify(Object.fromEntries(gemTooltipCache)), 'utf8');
      } catch {}
    }, 600);
  }
  async function tryFetchPoe2dbGemUrl(url, queryName, kind) {
    try {
      const res = await net.fetch(url, {
        headers: { 'User-Agent': `PoE2-Companion/${app.getVersion()}` },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return { parsed: null, html: '' };
      const html = await res.text();
      const parsed = parsePoe2dbGemHtml(html, queryName, kind || 'skill', res.url || url);
      if (parsed && (parsed.description || parsed.properties.length || parsed.sections.length)) {
        if (parsed.name && normalizeGemQueryName(parsed.name).toLowerCase() !== queryName.toLowerCase()) {
          parsed.matchedFrom = queryName;
        }
        return { parsed, html };
      }
      return { parsed: null, html };
    } catch {
      return { parsed: null, html: '' };
    }
  }
  async function resolveGemTooltip(name, kind = 'skill') {
    const clean = normalizeGemQueryName(name);
    if (!clean) return { ok: false, name: '' };
    const cacheKey = `${clean.toLowerCase()}::${String(kind || 'skill').toLowerCase()}`;
    const legacyKey = clean.toLowerCase();
    const cached = gemTooltipCache.get(cacheKey) || gemTooltipCache.get(legacyKey);
    if (cached) return { ok: true, gem: cached, cached: true };
    if (gemTooltipInFlight.has(cacheKey)) return gemTooltipInFlight.get(cacheKey);
    const task = (async () => {
      const slugs = buildGemSlugCandidates(clean, { kind, knownGemKeys: knownGemIconKeys });
      for (const slug of slugs) {
        const url = `https://poe2db.tw/us/${slug}`;
        const { parsed } = await tryFetchPoe2dbGemUrl(url, clean, kind);
        if (parsed) {
          gemTooltipCache.set(cacheKey, parsed);
          scheduleGemCacheSave();
          return { ok: true, gem: parsed };
        }
      }
      const searchUrl = buildGemSearchUrl(clean);
      if (searchUrl) {
        const directSearch = await tryFetchPoe2dbGemUrl(searchUrl, clean, kind);
        if (directSearch.parsed) {
          gemTooltipCache.set(cacheKey, directSearch.parsed);
          scheduleGemCacheSave();
          return { ok: true, gem: directSearch.parsed };
        }
        if (directSearch.html) {
          const searchSlugs = extractSearchGemSlugs(directSearch.html, clean, 4);
          for (const sSlug of searchSlugs) {
            const { parsed } = await tryFetchPoe2dbGemUrl(`https://poe2db.tw/us/${sSlug}`, clean, kind);
            if (parsed) {
              gemTooltipCache.set(cacheKey, parsed);
              scheduleGemCacheSave();
              return { ok: true, gem: parsed };
            }
          }
        }
      }
      return { ok: false, name: clean };
    })().finally(() => gemTooltipInFlight.delete(cacheKey));
    gemTooltipInFlight.set(cacheKey, task);
    return task;
  }
  ipcMain.handle('build:get-gem-info', (_event, payload) => {
    const name = typeof payload === 'string' ? payload : payload?.name;
    const kind = typeof payload === 'object' ? payload?.kind : 'skill';
    return resolveGemTooltip(name, kind);
  });
  ipcMain.handle('build:decode-pob', async (_event, raw) => {
    const pob = decodePobInput(raw);
    const { icons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(pob));
    applyResolvedUniqueMods(pob, itemMods);
    pob.iconMap = icons;
    return pob;
  });
  ipcMain.handle('build:parse-item', (_event, payload) => {
    const raw = payload?.clipboard ? clipboard.readText() : String(payload?.raw || '');
    if (!raw.trim()) throw new Error('No item text found in clipboard or text box. Hover over an item in-game and press Ctrl+C.');
    const item = parseItem(raw);
    const lines = item.modSections.flat().filter(l => !l.startsWith('{'));
    return { ok: true, raw, item: { ...item, modLines: lines, rawText: raw } };
  });
  ipcMain.handle('build:fetch-url', async (_event, rawUrl) => {
    const url = String(rawUrl || '').trim();
    if (!/^https:\/\/(?:www\.)?(?:mobalytics\.gg|poe\.ninja|poe2\.ninja|pobb\.in)\//i.test(url)) {
      throw new Error('Enter a valid Mobalytics, poe.ninja, or pobb.in link.');
    }
    if (/^https:\/\/(?:www\.)?pobb\.in\/([A-Za-z0-9_-]+)/i.test(url)) {
      const id = url.match(/pobb\.in\/([A-Za-z0-9_-]+)/i)[1];
      const res = await net.fetch(`https://pobb.in/${id}/raw`, {
        headers: { 'User-Agent': 'PoE2-Ashmark/0.9.1' }, signal: AbortSignal.timeout(10000)
      });
      if (!res.ok) throw new Error(`pobb.in did not respond (HTTP ${res.status}).`);
      const code = await res.text();
      const pob = decodePobInput(code);
      const { icons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(pob));
      applyResolvedUniqueMods(pob, itemMods);
      pob.iconMap = icons;
      return { ...pob, source: 'pobb.in', raw: code, url };
    }
    const source = url.includes('ninja') ? 'poe.ninja' : 'Mobalytics';
    try {
      const page = await fetchPageWithBrowser(url);
      if (page.blocked) {
        return {
          ok: false,
          blocked: true,
          source,
          url,
          message: `${source} could not be read due to Cloudflare / anti-bot protection. Open it in your browser and import a PoB2 code or .build file instead.`
        };
      }
      const cleanTitle = (page.h1 || page.title)
        .replace(/^PoE\s*2[\s\u00a0\n]+/i, '')
        .replace(/^Builds\s*[-–|]\s*/i, '')
        .replace(/[\s\u00a0\n]+/g, ' ')
        .replace(/\s*[|\-–]\s*(?:Path of Exile 2|Mobalytics|poe\.ninja|poe2\.ninja).*$/i, '')
        .trim();
      const inferNinjaLeagueFromUrl = u => {
        const m = /poe2?\.ninja\/poe2\/builds\/([^/?#]+)/i.exec(String(u || ''));
        if (!m) return '';
        const slug = m[1].toLowerCase();
        if (slug === 'conquerorsofwraeclast') return 'Conquerors of Wraeclast';
        if (slug === 'standard') return 'Standard';
        if (slug === 'hardcore') return 'Hardcore';
        return '';
      };
      if (page.pobCode) {
        try {
          const pob = decodePobInput(page.pobCode);
          if (page.mobaDoc) mergeMobalyticsDocument(pob, page.mobaDoc, { activeVariantName: page.activeVariantName || '', url });
          const { icons: dbIcons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(pob));
          applyResolvedUniqueMods(pob, itemMods);
          return {
            ...pob,
            league: pob.league || inferNinjaLeagueFromUrl(url),
            title: cleanTitle && !/just a moment/i.test(cleanTitle) ? `${cleanTitle} (${pob.ascendancy || pob.className})` : pob.title,
            iconMap: sanitizeBuildIconMap({ ...dbIcons, ...(page.iconMap || {}), ...(pob.iconMap || {}) }),
            source, raw: page.pobCode, url
          };
        } catch {}
      }
      if (page.buildFile?.buffer?.length) {
        try {
          const buf = page.buildFile.buffer;
          const isZip = buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50;
          const opts = { activeVariantName: page.activeVariantName || '', title: cleanTitle, url };
          const parsed = isZip
            ? parsePoe2BuildZipBuffer(buf, opts)
            : parsePoe2BuildJson(JSON.parse(buf.toString('utf8')), opts);
          if (page.mobaDoc) mergeMobalyticsDocument(parsed, page.mobaDoc, opts);
          const { icons: dbIcons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(parsed));
          applyResolvedUniqueMods(parsed, itemMods);
          return {
            ...parsed,
            title: cleanTitle || parsed.title,
            iconMap: sanitizeBuildIconMap({ ...dbIcons, ...(page.iconMap || {}), ...(parsed.iconMap || {}) }),
            source, url
          };
        } catch {}
      }
      if (page.mobaDoc?.data?.buildVariants?.values?.length) {
        try {
          const opts = { activeVariantName: page.activeVariantName || '', title: cleanTitle, url };
          const parsed = parseMobalyticsDocument(page.mobaDoc, opts);
          const { icons: dbIcons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(parsed));
          applyResolvedUniqueMods(parsed, itemMods);
          return {
            ...parsed,
            title: cleanTitle || parsed.title,
            iconMap: sanitizeBuildIconMap({ ...dbIcons, ...(page.iconMap || {}), ...(parsed.iconMap || {}) }),
            source, url
          };
        } catch {}
      }
      if (cleanTitle && !/just a moment|attention required|cloudflare|verify you are human/i.test(cleanTitle)) {
        const combined = `${cleanTitle}\n${page.body}`;
        let className = '';
        let ascendancy = '';
        for (const [asc, cls] of Object.entries(ASCENDANCY_CLASS)) {
          if (new RegExp(`\\b${asc}\\b`, 'i').test(combined)) {
            ascendancy = asc.replace(/\b\w/g, c => c.toUpperCase());
            className = cls;
            break;
          }
        }
        const summaryLines = page.body.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 20 && l.length < 180).slice(0, 6).join('\n');
        return { ok: true, title: cleanTitle, className, ascendancy, description: summaryLines, iconMap: page.iconMap || {}, url, source };
      }
    } catch {}
    const slugInfo = parseBuildFromSlug(url);
    return {
      ok: true, partial: true,
      title: slugInfo.title, className: slugInfo.className, ascendancy: slugInfo.ascendancy,
      description: `Kaynak: ${url}`,
      url, source,
      message: `${source} page could not be fully read; basic info was extracted from the URL. Use a PoB2 export code, .build file, or pobb.in link for full import.`
    };
  });
  ipcMain.handle('build:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select build export file', properties: ['openFile'],
      filters: [{ name: 'Build / ZIP / Text / JSON', extensions: ['build', 'zip', 'json', 'txt', 'xml'] }, { name: 'All files', extensions: ['*'] }]
    });
    if (result.canceled || !result.filePaths[0]) return null;
    const filePath = result.filePaths[0];
    const buf = fs.readFileSync(filePath);
    const isZip = buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50;
    if (isZip) {
      const pob = parsePoe2BuildZipBuffer(buf, {});
      const { icons, itemMods } = await resolveIconsForNames(collectBuildAssetQueries(pob));
      applyResolvedUniqueMods(pob, itemMods);
      pob.iconMap = icons;
      return { filePath, name: path.basename(filePath), parsed: pob, content: pob.raw || '' };
    }
    return { filePath, name: path.basename(filePath), content: buf.toString('utf8') };
  });
  ipcMain.handle('overlay:hide', () => {
    captureRevision++;
    queuedCapture = null;
    generation++;
    tradeSession = null;
    searchController?.abort();
    priceOverlay?.hide();
    waystoneOverlay?.hide();
  });
  ipcMain.handle('i18n:get-language', () => resolveLanguageState());
  ipcMain.handle('i18n:set-language', (_event, pref) => {
    const cleanPref = pref === 'en' || pref === 'tr' ? pref : 'auto';
    const cur = readSettings();
    if (cleanPref === 'auto') {
      delete cur.language;
      fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
      fs.writeFileSync(settingsPath(), JSON.stringify(cur, null, 2), 'utf8');
    } else {
      saveSettings({ language: cleanPref });
    }
    const nextState = resolveLanguageState();
    for (const win of [mainWindow, priceOverlay, waystoneOverlay]) {
      if (win && !win.isDestroyed()) {
        win.webContents.send('i18n:language-changed', nextState);
      }
    }
    return nextState;
  });
  ipcMain.handle('clipboard:read-text', event => {
    if (event.sender !== mainWindow?.webContents) return '';
    return clipboard.readText() || '';
  });
  ipcMain.handle('waystone:open-analyzer', (_event, raw) => {
    waystoneOverlay?.hide();
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('waystone:load-analyzer', String(raw || ''));
    return true;
  });
  ipcMain.handle('crafting:open-item', (_event, raw) => {
    priceOverlay?.hide();
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('crafting:load-item', String(raw || ''));
    return true;
  });
  const CraftingData = require('./crafting-data');
  const EconomySync = require('./economy-sync-service');
  const economyService = EconomySync.createEconomyService({
    userDataDir: app.getPath('userData'),
    defaultLeague: DEFAULT_LEAGUE,
    craftingData: CraftingData,
    onNotify: triggeredList => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('economy:alerts-triggered', triggeredList);
      }
      if (Notification?.isSupported?.() && Array.isArray(triggeredList) && triggeredList.length) {
        const first = triggeredList[0];
        try {
          new Notification({
            title: `PoE 2 Economy Alert — ${first.itemName}`,
            body: `${first.condition} ${first.threshold} ${first.quoteCurrency} (Observed: ${first.observedValue})`
          }).show();
        } catch {}
      }
    }
  });

  ipcMain.handle('crafting:get-exchange-rates', async (_event, league) => {
    const lg = typeof league === 'string' && league.trim() ? league.trim() : DEFAULT_LEAGUE;
    try {
      const payload = await economyService.getExchangeRatesPayload(lg);
      // Fill any missing Omen/Special icons opportunistically from PoE2DB
      const registries = [...(CraftingData.OMENS || []), ...(CraftingData.SPECIAL_MATERIALS || [])];
      const missing = registries.filter(r => r.name && !payload.icons?.[r.id]).slice(0, 10);
      if (missing.length) {
        const extra = await resolveIconsForNames(missing.map(m => ({ name: m.name, kind: 'currency' }))).catch(() => null);
        for (const m of missing) {
          const ic = extra?.icons?.[m.name.toLowerCase()];
          if (ic) {
            payload.icons[m.id] = ic;
            payload.icons[m.name.toLowerCase()] = ic;
          }
        }
      }
      return payload;
    } catch (err) {
      return { ok: false, league: lg, error: err.message, source: 'Reference baseline (Exchange unreachable)' };
    }
  });

  ipcMain.handle('economy:get-leagues', () => economyService.getLeagues());
  ipcMain.handle('economy:get-state', (_event, league) => {
    const lg = typeof league === 'string' && league.trim() ? league.trim() : (readSettings().league || DEFAULT_LEAGUE);
    return economyService.buildUnifiedLeagueView(lg);
  });
  ipcMain.handle('economy:sync', async (_event, opts = {}) => {
    const lg = typeof opts?.league === 'string' && opts.league.trim() ? opts.league.trim() : (readSettings().league || DEFAULT_LEAGUE);
    return economyService.syncLeague(lg, {
      force: Boolean(opts?.force),
      gggHours: opts?.gggHours ?? 4,
      onProgress: p => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('economy:sync-progress', { league: lg, ...p });
        }
      }
    });
  });
  ipcMain.handle('economy:cancel-sync', () => economyService.cancelSync());
  ipcMain.handle('economy:get-item-detail', (_event, payload) => {
    const lg = typeof payload?.league === 'string' && payload.league.trim() ? payload.league.trim() : (readSettings().league || DEFAULT_LEAGUE);
    return economyService.getItemDetail(lg, payload);
  });
  ipcMain.handle('economy:get-watchlist', () => economyService.store.readWatchlist());
  ipcMain.handle('economy:save-watchlist', (_event, patch) => economyService.store.saveWatchlist(patch));
  ipcMain.handle('economy:get-filter-suggestions', (_event, payload) => {
    const lg = typeof payload?.league === 'string' && payload.league.trim() ? payload.league.trim() : (readSettings().league || DEFAULT_LEAGUE);
    return economyService.computeFilterSuggestions(lg, payload?.overrides || {});
  });
  ipcMain.handle('market:settings', () => ({ league: readSettings().league || DEFAULT_LEAGUE, hotkey: activeHotkey }));
  ipcMain.handle('market:leagues', () => trade.leagues());
  ipcMain.handle('market:set-league', (_event, league) => {
    if (typeof league !== 'string' || !league.trim() || league.length > 100) throw new Error('Enter a valid league name.');
    saveSettings({ league: league.trim() });
    return league.trim();
  });
  ipcMain.handle('market:load', (_event, payload) => {
    captureRevision++;
    queuedCapture = null;
    const raw = payload?.clipboard ? clipboard.readText() : payload?.raw;
    return openOverlay(raw, screen.getCursorScreenPoint(), raw ? '' : 'No item text on the clipboard.', true, Boolean(payload?.forceTrade));
  });
  ipcMain.handle('market:build-url', (event, input) => {
    if (event.sender !== priceOverlay?.webContents || !tradeSession || tradeSession.token !== input?.token) return null;
    return trade.buildOverlayUrl(tradeSession.item, input.league, input.options);
  });
  function summarizeMarketResult(result) {
    const listings = Array.isArray(result?.listings) ? result.listings : [];
    const total = Number.isFinite(result?.total) ? result.total : listings.length;
    if (!listings.length) return { priceSummary: total === 0 ? 'No listings found' : '', totalListings: total || 0, icon: '' };
    const first = listings[0];
    const sameCur = listings.filter(l => l.currency === first.currency).map(l => l.amount);
    const min = Math.min(...sameCur);
    const max = Math.max(...sameCur.slice(0, 6));
    const range = min === max ? `${min} ${first.currency}` : `${min}–${max} ${first.currency}`;
    const listingIcon = listings.find(l => l.icon)?.icon || '';
    return { priceSummary: `${range}${total ? ` (${total})` : ''}`, totalListings: total, icon: listingIcon };
  }
  ipcMain.handle('market:search', async (event, input) => {
    if (event.sender !== priceOverlay?.webContents || !tradeSession || tradeSession.token !== input?.token) return null;
    const session = tradeSession;
    session.page = null;
    searchController?.abort();
    const controller = new AbortController();
    searchController = controller;
    try {
      const { nextPage, ...result } = await trade.search(session.item, input.league, input.options, controller.signal);
      if (controller.signal.aborted || tradeSession !== session) return null;
      session.page = nextPage ? { id: input.searchId, load: nextPage } : null;
      if (mainWindow && !mainWindow.isDestroyed() && session.item) {
        const sum = summarizeMarketResult(result);
        const title = session.item.rarity === 'unique' && session.item.name
          ? session.item.name
          : (session.item.type || session.item.name || 'Item');
        mainWindow.webContents.send('market:history-record', {
          raw: session.raw || '',
          title,
          baseType: session.item.type || '',
          rarity: session.item.rarity || 'rare',
          itemClass: session.item.itemClass || '',
          league: input.league || readSettings().league || DEFAULT_LEAGUE,
          icon: sum.icon,
          mods: (session.item.stats || []).map(s => s.text).filter(Boolean).slice(0, 6),
          priceSummary: sum.priceSummary,
          totalListings: sum.totalListings,
          updatedAt: Date.now()
        });
      }
      return result;
    } catch (error) {
      if (controller.signal.aborted) return null;
      return { ok: false, message: error.message };
    } finally {
      if (searchController === controller) searchController = null;
    }
  });
  ipcMain.handle('market:quick-check', async (event, payload) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, message: 'Unauthorized.' };
    const raw = payload?.clipboard ? clipboard.readText() : String(payload?.raw || '');
    if (!raw || !raw.trim()) return { ok: false, message: 'No item text found in clipboard or text box.' };
    const league = String(payload?.league || readSettings().league || DEFAULT_LEAGUE).trim();
    try {
      const item = await trade.prepare(raw, league);
      const { nextPage: _np, ...result } = await trade.search(item, league, { minMatches: Math.min(3, item.stats?.length || 0) });
      const sum = summarizeMarketResult(result);
      const title = item.rarity === 'unique' && item.name ? item.name : (item.type || item.name || 'Item');
      const assetKey = item.rarity === 'unique' && item.name ? item.name : item.type;
      let resolvedIcon = sum.icon;
      if (!resolvedIcon && assetKey) {
        const { icons } = await resolveIconsForNames([{ name: assetKey, kind: item.rarity === 'unique' ? 'unique' : 'item' }]).catch(() => ({ icons: {} }));
        resolvedIcon = icons?.[assetKey.toLowerCase()] || '';
      }
      const entry = {
        raw,
        title,
        baseType: item.type || '',
        rarity: item.rarity || 'rare',
        itemClass: item.itemClass || '',
        league,
        icon: resolvedIcon,
        mods: (item.stats || []).map(s => s.text).filter(Boolean).slice(0, 6),
        priceSummary: sum.priceSummary,
        totalListings: sum.totalListings,
        updatedAt: Date.now()
      };
      return { ok: true, entry, listings: (result.listings || []).slice(0, 12), url: result.url || '', total: result.total || 0 };
    } catch (err) {
      return { ok: false, message: err?.message || 'Quick price check failed.' };
    }
  });
  ipcMain.handle('market:more', async (event, input) => {
    const session = tradeSession;
    if (event.sender !== priceOverlay?.webContents || !session || session.token !== input?.token ||
      !session.page || session.page.id !== input.searchId || searchController) return null;
    const controller = new AbortController();
    searchController = controller;
    try {
      return await session.page.load(controller.signal);
    } catch (error) {
      return controller.signal.aborted ? null : { ok: false, message: 'Listing details · ' + error.message };
    } finally {
      if (searchController === controller) searchController = null;
    }
  });
  let upgradeSearchController = null;
  let upgradeSearchSession = null;

  ipcMain.handle('upgrade:parse-item', async (event, payload) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, code: 'unauthorized', message: 'Yetkisiz istek.' };
    try {
      const raw = payload?.clipboard ? clipboard.readText() : String(payload?.raw || '');
      if (!raw || !raw.trim()) {
        return {
          ok: false,
          code: 'empty_clipboard',
          message: 'No item text found in clipboard. Hover over an item in-game and copy with Ctrl+C.'
        };
      }
      if (raw.length > 32000) {
        return {
          ok: false,
          code: 'invalid_item_text',
          message: 'Copied text is too long to be a valid PoE 2 item block.'
        };
      }
      const item = parseItem(raw);
      const lines = item.modSections.flat().filter(l => !l.startsWith('{'));
      const assetName = item.rarity === 'unique' && item.name ? item.name : item.type;
      const { icons } = assetName ? await resolveIconsForNames([{ name: assetName, kind: item.rarity === 'unique' ? 'unique' : 'item' }]).catch(() => ({ icons: {} })) : { icons: {} };
      return { ok: true, rawText: raw, item: { ...item, modLines: lines }, icons };
    } catch (err) {
      return {
        ok: false,
        code: /English/i.test(err?.message || '') ? 'unsupported_item_format' : 'invalid_item_text',
        message: 'Could not read item text. Set the game language to English and press Ctrl+C while hovering over the item.',
        detail: err?.message || ''
      };
    }
  });

  ipcMain.handle('upgrade:cancel', event => {
    if (event.sender !== mainWindow?.webContents) return false;
    upgradeSearchController?.abort();
    upgradeSearchController = null;
    return true;
  });

  ipcMain.handle('upgrade:search', async (event, input) => {
    if (event.sender !== mainWindow?.webContents) return null;
    const league = String(input?.league || '').trim();
    const body = input?.body;
    const searchId = String(input?.searchId || '');
    if (!league || league.length > 100 || !body || typeof body !== 'object' || !body.query || typeof body.query !== 'object') {
      return { ok: false, message: 'Invalid search parameters.' };
    }
    upgradeSearchController?.abort();
    const controller = new AbortController();
    upgradeSearchController = controller;
    upgradeSearchSession = null;
    try {
      const { nextPage, ...res } = await trade.searchUpgradeQuery(body, league, controller.signal);
      if (controller.signal.aborted) return { ok: false, cancelled: true };
      upgradeSearchSession = nextPage ? { id: searchId, load: nextPage } : null;
      return res;
    } catch (error) {
      return controller.signal.aborted ? { ok: false, cancelled: true } : { ok: false, message: error.message };
    } finally {
      if (upgradeSearchController === controller) upgradeSearchController = null;
    }
  });

  ipcMain.handle('upgrade:more', async (event, input) => {
    if (event.sender !== mainWindow?.webContents) return null;
    const searchId = String(input?.searchId || '');
    if (!upgradeSearchSession || upgradeSearchSession.id !== searchId || !upgradeSearchSession.load || upgradeSearchController) return null;
    const controller = new AbortController();
    upgradeSearchController = controller;
    try {
      return await upgradeSearchSession.load(controller.signal);
    } catch (error) {
      return controller.signal.aborted ? { ok: false, cancelled: true } : { ok: false, message: error.message };
    } finally {
      if (upgradeSearchController === controller) upgradeSearchController = null;
    }
  });

  ipcMain.handle('market:open', async (_event, value) => {
    const url = new URL(value);
    const allowed = url.protocol === 'https:' && !url.username && !url.password && !url.port && (
      (['pathofexile2.com', 'www.pathofexile2.com'].includes(url.hostname) && /^\/trade(?:\/|$)/.test(url.pathname))
      || (url.hostname === 'www.pathofexile.com' && /^\/trade2(?:\/|$)/.test(url.pathname))
      || ['mobalytics.gg', 'www.mobalytics.gg', 'poe.ninja', 'www.poe.ninja', 'poe2.ninja', 'www.poe2.ninja', 'pobb.in', 'poe2db.tw'].includes(url.hostname)
    );
    if (!allowed) throw new Error('Only supported PoE 2, Mobalytics, poe.ninja, pobb.in, and PoE2DB URLs can be opened.');
    await shell.openExternal(url.href);
  });

  ipcMain.handle('atlas:fetch-castles', async (event, league) => {
    if (event.sender !== mainWindow?.webContents) return { ok: false, message: 'Unauthorized.' };
    return castlesClient.fetchLeagueCastles(league || readSettings().league || DEFAULT_LEAGUE);
  });
  ipcMain.handle('atlas:read-state', event => {
    if (event.sender !== mainWindow?.webContents) return null;
    try {
      const p = path.join(app.getPath('userData'), 'atlas-studio-state.json');
      if (!fs.existsSync(p)) return null;
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch { return null; }
  });
  ipcMain.handle('atlas:write-state', (event, data) => {
    if (event.sender !== mainWindow?.webContents || !data || typeof data !== 'object') return false;
    try {
      const p = path.join(app.getPath('userData'), 'atlas-studio-state.json');
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch { return false; }
  });

  // Auto-updater (GitHub Releases: alperflz/poe2-companion-updates)
  function extractReleaseNotesLines(notesRaw) {
    if (!notesRaw) return [];
    const blocks = Array.isArray(notesRaw)
      ? notesRaw.map(n => (typeof n === 'string' ? n : String(n?.note || ''))).join('\n')
      : String(notesRaw || '');
    return blocks
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:li|p|div|h[1-6])>/gi, '\n')
      .replace(/<li[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#0*39;/gi, "'")
      .split(/\r?\n/)
      .map(s => s.replace(/^[-*]\s+/, '• ').trim())
      .filter(Boolean)
      .slice(0, 18);
  }

  let updaterState = {
    status: 'idle',
    version: app.getVersion(),
    latestVersion: null,
    releaseName: '',
    releaseDate: '',
    releaseNotes: [],
    progress: 0,
    transferred: 0,
    total: 0,
    bytesPerSecond: 0,
    message: '',
    errorDetail: '',
    canDownload: false,
    canInstall: false
  };
  function sendUpdaterState(patch = {}) {
    updaterState = { ...updaterState, ...patch, version: app.getVersion() };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('updater:status', updaterState);
    }
    return updaterState;
  }

  if (autoUpdater) {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.verifyUpdateCodeSignature = async () => null;
    autoUpdater.on('checking-for-update', () => {
      sendUpdaterState({
        status: 'checking',
        progress: 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0,
        errorDetail: '',
        message: 'Checking for updates…',
        canDownload: false,
        canInstall: false
      });
    });
    autoUpdater.on('update-available', info => {
      sendUpdaterState({
        status: 'available',
        latestVersion: info?.version || '',
        releaseName: info?.releaseName || '',
        releaseDate: info?.releaseDate || '',
        releaseNotes: extractReleaseNotesLines(info?.releaseNotes),
        progress: 0,
        transferred: 0,
        total: Number(info?.files?.[0]?.size || 0),
        bytesPerSecond: 0,
        errorDetail: '',
        message: `Update v${info?.version || ''} available`,
        canDownload: true,
        canInstall: false
      });
    });
    autoUpdater.on('update-not-available', info => {
      sendUpdaterState({
        status: 'up-to-date',
        latestVersion: info?.version || app.getVersion(),
        releaseNotes: [],
        progress: 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0,
        errorDetail: '',
        message: `Up to date (v${app.getVersion()})`,
        canDownload: false,
        canInstall: false
      });
    });
    autoUpdater.on('download-progress', p => {
      const pct = Math.max(0, Math.min(100, Math.round(p?.percent || 0)));
      sendUpdaterState({
        status: 'downloading',
        progress: pct,
        transferred: Number(p?.transferred || 0),
        total: Number(p?.total || updaterState.total || 0),
        bytesPerSecond: Number(p?.bytesPerSecond || 0),
        message: `Downloading update… ${pct}%`,
        canDownload: false,
        canInstall: false
      });
    });
    autoUpdater.on('update-downloaded', info => {
      const notes = extractReleaseNotesLines(info?.releaseNotes);
      sendUpdaterState({
        status: 'downloaded',
        latestVersion: info?.version || updaterState.latestVersion,
        releaseName: info?.releaseName || updaterState.releaseName,
        releaseDate: info?.releaseDate || updaterState.releaseDate,
        releaseNotes: notes.length ? notes : updaterState.releaseNotes,
        progress: 100,
        transferred: updaterState.total || updaterState.transferred,
        bytesPerSecond: 0,
        errorDetail: '',
        message: `Update v${info?.version || updaterState.latestVersion || ''} ready`,
        canDownload: false,
        canInstall: true
      });
    });
    autoUpdater.on('error', err => {
      const rawMsg = String(err?.message || '');
      const noRelease = /404|Cannot find latest|No published versions/i.test(rawMsg);
      sendUpdaterState({
        status: noRelease ? 'no-release' : 'error',
        progress: 0,
        bytesPerSecond: 0,
        errorDetail: noRelease ? '' : rawMsg.slice(0, 220),
        message: noRelease ? `No published update yet (v${app.getVersion()})` : 'Update check failed. Check your connection.',
        canDownload: false,
        canInstall: false
      });
    });
  }

  ipcMain.handle('updater:get-status', () => updaterState);
  ipcMain.handle('updater:check', async event => {
    if (event.sender !== mainWindow?.webContents) return updaterState;
    if (!app.isPackaged || !autoUpdater) {
      return sendUpdaterState({ status: 'dev-mode', errorDetail: '', message: 'Auto-update checks work in the installed Setup app.' });
    }
    try {
      await autoUpdater.checkForUpdates();
    } catch {}
    return updaterState;
  });
  ipcMain.handle('updater:download', async event => {
    if (event.sender !== mainWindow?.webContents || !app.isPackaged || !autoUpdater || !updaterState.canDownload) return updaterState;
    try {
      await autoUpdater.downloadUpdate();
    } catch {}
    return updaterState;
  });
  ipcMain.handle('updater:install', event => {
    if (event.sender !== mainWindow?.webContents || !app.isPackaged || !autoUpdater || !updaterState.canInstall) return false;
    sendUpdaterState({ status: 'installing', progress: 100, canDownload: false, canInstall: false, message: 'Applying update silently…' });
    globalShortcut.unregisterAll();
    try { captureWorker.close(); } catch {}

    const installerPath = autoUpdater.installerPath || autoUpdater?.downloadedUpdateHelper?.file || '';
    const scriptSrc = path.join(__dirname, 'standalone-updater.ps1');
    const logoSrc = path.join(__dirname, '..', 'assets', 'brand', 'icon-256.png');

    if (process.platform === 'win32' && installerPath && fs.existsSync(installerPath) && fs.existsSync(scriptSrc)) {
      try {
        const workDir = path.join(os.tmpdir(), 'poe2-companion-updater-ui');
        fs.mkdirSync(workDir, { recursive: true });
        const tempScript = path.join(workDir, 'standalone-updater.ps1');
        const tempLogo = path.join(workDir, 'ashmark-icon.png');
        const configPath = path.join(workDir, 'updater-config.json');
        const vbsPath = path.join(workDir, 'launch-updater.vbs');

        // Write UTF-8 with BOM so Windows PowerShell 5.1 preserves Turkish characters and symbols cleanly
        const psBytes = fs.readFileSync(scriptSrc);
        const hasBom = psBytes.length >= 3 && psBytes[0] === 0xEF && psBytes[1] === 0xBB && psBytes[2] === 0xBF;
        fs.writeFileSync(tempScript, hasBom ? psBytes : Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), psBytes]));
        if (fs.existsSync(logoSrc)) fs.writeFileSync(tempLogo, fs.readFileSync(logoSrc));

        const lang = resolveLanguageState()?.language === 'tr' ? 'tr' : 'en';
        fs.writeFileSync(configPath, JSON.stringify({
          parentPid: process.pid,
          installerPath,
          installDir: path.dirname(process.execPath),
          appExe: process.execPath,
          logoPath: fs.existsSync(tempLogo) ? tempLogo : '',
          fromVersion: app.getVersion(),
          toVersion: String(updaterState.latestVersion || app.getVersion()),
          lang
        }, null, 2), 'utf8');

        // Launch detached via WScript.Shell so PowerShell does not silently exit under Node DETACHED_PROCESS
        const cmdLine = `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -STA -File ""${tempScript}"" -ConfigPath ""${configPath}""`;
        fs.writeFileSync(vbsPath, `Set sh = CreateObject("WScript.Shell")\r\nsh.Run "${cmdLine}", 0, False\r\n`, 'utf8');
        const child = spawn('wscript.exe', ['//B', '//Nologo', vbsPath], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        setTimeout(() => {
          try { priceOverlay?.destroy(); } catch {}
          try { waystoneOverlay?.destroy(); } catch {}
          try { captureMarker?.destroy(); } catch {}
          try { mainWindow?.destroy(); } catch {}
          app.exit(0);
        }, 220);
        return true;
      } catch {}
    }

    setTimeout(() => {
      try { autoUpdater.quitAndInstall(true, true); } catch {}
    }, 180);
    return true;
  });

  if (app.isPackaged && autoUpdater) {
    setTimeout(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 3500);
  }
  app.on('activate', () => { if (!mainWindow) createWindow(); });
});
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  clearTimeout(markerTimer);
  captureWorker.close();
});
