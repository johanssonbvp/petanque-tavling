// Petanque Tävling som Mac-app: öppnar fönstret, sköter filer, meny och utskrift.
// Själva programmet (lottning, tabeller) ligger i webbfilerna i mappen "webb".
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

// Sparade uppgifter ligger kvar i den gamla mappen "Swiss Bucholz", så att en pågående tävling inte försvinner
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'Swiss Bucholz'));

let fonster = null;
let aktuellFil = null;  // tävlingsfilen som hålls uppdaterad automatiskt
let vantandeFil = null; // fil som just öppnats men ännu inte bekräftats av programmet

function sattTitel() {
  if (fonster) fonster.setTitle('Petanque Tävling' + (aktuellFil ? ' – ' + path.basename(aktuellFil) : ''));
}

// Skriver först till en tillfällig fil, så att en avbruten sparning aldrig förstör tävlingen
function skrivFil(fil, text) {
  const tmp = fil + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, fil);
}

function skapaFonster() {
  fonster = new BrowserWindow({
    width: 1200, height: 850, minWidth: 800, minHeight: 600,
    backgroundColor: '#1d3448',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  fonster.loadFile(path.join(__dirname, 'webb', 'index.html'));
  fonster.on('page-title-updated', e => e.preventDefault()); // titeln styrs av sattTitel
  sattTitel();
  // Appen ska aldrig lämna sina egna filer eller öppna nya fönster
  fonster.webContents.on('will-navigate', e => e.preventDefault());
  fonster.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fonster.on('closed', () => { fonster = null; });
}

// ---------- Filer ----------

ipcMain.handle('sparaSom', async (_e, namn, json) => {
  const val = await dialog.showSaveDialog(fonster, {
    title: 'Spara tävlingen',
    defaultPath: aktuellFil || path.join(app.getPath('documents'), namn + '.json'),
    filters: [{ name: 'Petanque Tävling', extensions: ['json'] }]
  });
  if (val.canceled || !val.filePath) return false;
  try { skrivFil(val.filePath, json); } catch (e) {
    dialog.showErrorBox('Kunde inte spara', String(e.message));
    return false;
  }
  aktuellFil = val.filePath;
  sattTitel();
  return true;
});

ipcMain.handle('oppna', async () => {
  const val = await dialog.showOpenDialog(fonster, {
    title: 'Öppna sparad tävling',
    defaultPath: aktuellFil ? path.dirname(aktuellFil) : app.getPath('documents'),
    filters: [{ name: 'Petanque Tävling', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (val.canceled || !val.filePaths[0]) return null;
  try {
    const text = fs.readFileSync(val.filePaths[0], 'utf8');
    vantandeFil = val.filePaths[0];
    return text;
  } catch (e) {
    dialog.showErrorBox('Kunde inte öppna filen', String(e.message));
    return null;
  }
});

// Programmet godtog inte filen (eller användaren ångrade sig)
ipcMain.on('glomFil', () => { vantandeFil = null; });

ipcMain.on('nyttDokument', () => { aktuellFil = null; vantandeFil = null; sattTitel(); });

// Anropas efter varje ändring. Uppdaterar den sparade filen om det finns en.
ipcMain.on('autospara', (_e, json) => {
  if (vantandeFil) { aktuellFil = vantandeFil; vantandeFil = null; sattTitel(); }
  if (!aktuellFil) return;
  try { skrivFil(aktuellFil, json); } catch (e) { /* nästa ändring försöker igen */ }
});

// ---------- Utskrift ----------

// Öppnar Macens utskriftsfönster. Efteråt återgår sidan till vanlig visning.
ipcMain.on('skriv', (_e, liggande) => {
  if (!fonster) return;
  fonster.webContents.print({ landscape: !!liggande }, () => {
    if (fonster) fonster.webContents.executeJavaScript('efterUtskrift()');
  });
});

// ---------- Meny ----------

function skickaMeny(val) { if (fonster) fonster.webContents.send('meny', val); }

function byggMeny() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Petanque Tävling', submenu: [
      { role: 'about', label: 'Om Petanque Tävling' }, { type: 'separator' },
      { role: 'hide', label: 'Göm Petanque Tävling' }, { role: 'hideOthers', label: 'Göm andra' }, { role: 'unhide', label: 'Visa alla' },
      { type: 'separator' }, { role: 'quit', label: 'Avsluta Petanque Tävling' }
    ] },
    { label: 'Arkiv', submenu: [
      { label: 'Ny tävling', accelerator: 'CmdOrCtrl+N', click: () => skickaMeny('ny') },
      { label: 'Öppna sparad tävling…', accelerator: 'CmdOrCtrl+O', click: () => skickaMeny('oppna') },
      { label: 'Spara tävlingen…', accelerator: 'CmdOrCtrl+S', click: () => skickaMeny('spara') },
      { type: 'separator' },
      { label: 'Skriv ut…', accelerator: 'CmdOrCtrl+P', click: () => skickaMeny('skriv') }
    ] },
    { label: 'Redigera', submenu: [
      { role: 'undo', label: 'Ångra' }, { role: 'redo', label: 'Gör om' }, { type: 'separator' },
      { role: 'cut', label: 'Klipp ut' }, { role: 'copy', label: 'Kopiera' }, { role: 'paste', label: 'Klistra in' },
      { role: 'selectAll', label: 'Markera allt' }
    ] },
    { label: 'Gå till', submenu: [
      { label: 'Lag', accelerator: 'CmdOrCtrl+1', click: () => skickaMeny('flik:start') },
      { label: 'Listor', accelerator: 'CmdOrCtrl+2', click: () => skickaMeny('flik:listor') },
      { label: 'Omgångar', accelerator: 'CmdOrCtrl+3', click: () => skickaMeny('flik:omgangar') },
      { label: 'Tabell / grupper', accelerator: 'CmdOrCtrl+4', click: () => skickaMeny('flik:tabell') },
      { label: 'Slutspel', accelerator: 'CmdOrCtrl+5', click: () => skickaMeny('flik:slutspel') },
      { type: 'separator' },
      { label: 'Lotta nästa omgång', accelerator: 'CmdOrCtrl+L', click: () => skickaMeny('lotta') },
      { label: 'Storbild på/av', accelerator: 'CmdOrCtrl+B', click: () => skickaMeny('storbild') }
    ] },
    { label: 'Visa', submenu: [
      { role: 'resetZoom', label: 'Normal storlek' }, { role: 'zoomIn', label: 'Zooma in' }, { role: 'zoomOut', label: 'Zooma ut' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Helskärm' }
    ] },
    { label: 'Fönster', submenu: [{ role: 'minimize', label: 'Minimera' }, { role: 'close', label: 'Stäng' }] }
  ]));
}

app.whenReady().then(() => {
  byggMeny();
  skapaFonster();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) skapaFonster(); });
});
app.on('window-all-closed', () => app.quit());
