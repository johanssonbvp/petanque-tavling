// Startar Petanque-app som ett eget Windowsprogram.
const { app, BrowserWindow, ipcMain, screen, Menu, shell, dialog, session } = require("electron");
const path = require("path"), fs = require("fs");

let fonster = null;
app.setName("Petanque-app");

// Bara ett exemplar åt gången, så att två fönster inte sparar över varandra
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (fonster) { if (fonster.isMinimized()) fonster.restore(); fonster.focus(); } });

function oppna() {
  fonster = new BrowserWindow({
    width: 1280, height: 860, minWidth: 700, minHeight: 500, title: "Petanque-app", backgroundColor: "#e9edee",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  // Publikskärmen läggs i helskärm på den andra skärmen om det finns en
  fonster.webContents.setWindowOpenHandler(({ url }) => {
    if (url !== "about:blank" && url !== "") return { action: "deny" };
    const huvud = screen.getDisplayMatching(fonster.getBounds());
    const extra = screen.getAllDisplays().find(d => d.id !== huvud.id);
    return { action: "allow", overrideBrowserWindowOptions: extra
      ? { ...extra.bounds, fullscreen: true, autoHideMenuBar: true, title: "Publikskärm" }
      : { width: 1280, height: 720, autoHideMenuBar: true, title: "Publikskärm" } };
  });
  // F11 växlar helskärm och Esc stänger publikskärmen
  fonster.webContents.on("did-create-window", barn => {
    barn.webContents.on("before-input-event", (h, t) => {
      if (t.type !== "keyDown") return;
      if (t.key === "F11") barn.setFullScreen(!barn.isFullScreen());
      if (t.key === "Escape") barn.close();
    });
    fonster.once("closed", () => { if (!barn.isDestroyed()) barn.close(); });
  });
  // Programmet ska aldrig lämna sin egen sida
  fonster.webContents.on("will-navigate", h => h.preventDefault());
  fonster.loadFile(path.join(__dirname, "index.html"));
  fonster.on("closed", () => { fonster = null; });
}

// Sparar säkerhetskopior i Dokument\Petanque-app. De 50 senaste behålls.
const mapp = () => path.join(app.getPath("documents"), "Petanque-app");
ipcMain.on("spara-kopia", (h, namn, text) => {
  if (typeof namn !== "string" || typeof text !== "string") return;
  try {
    fs.mkdirSync(mapp(), { recursive: true });
    const tid = new Date().toLocaleString("sv-SE").replace(/:/g, ".");
    const fil = path.basename(namn).replace(/[<>:"/\\|?*]/g, "").replace(/\.json$/, "");
    fs.writeFileSync(path.join(mapp(), `${fil} (sparad ${tid}).json`), text, "utf8");
    const gamla = fs.readdirSync(mapp()).filter(f => / \(sparad [\d .-]+\)\.json$/.test(f))
      .map(f => ({ f, t: fs.statSync(path.join(mapp(), f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(50);
    gamla.forEach(x => fs.unlinkSync(path.join(mapp(), x.f)));
  } catch (fel) { console.error("Kopian kunde inte sparas:", fel.message); }
});

// En fil per tävling som alltid visar det senaste läget. Den skrivs först under ett
// tillfälligt namn, så att den gamla filen finns kvar om datorn stängs av mitt i.
ipcMain.on("spara-lopande", (h, id, namn, text) => {
  if (![id, namn, text].every(x => typeof x === "string")) return;
  try {
    fs.mkdirSync(mapp(), { recursive: true });
    const slut = ` (senaste läget ${id.replace(/[^a-z0-9]/gi, "").slice(-5)}).json`;
    const fil = path.basename(namn).replace(/[<>:"/\\|?*]/g, "").replace(/\.json$/, "") + slut, tillf = path.join(mapp(), "sparar.tmp");
    fs.writeFileSync(tillf, text, "utf8"); fs.renameSync(tillf, path.join(mapp(), fil));
    // Har tävlingen bytt namn tas filen med det gamla namnet bort
    fs.readdirSync(mapp()).filter(f => f.endsWith(slut) && f !== fil).forEach(f => fs.unlinkSync(path.join(mapp(), f)));
  } catch (fel) { console.error("Senaste läget kunde inte sparas:", fel.message); }
});

// Visar ett dokument som PDF och sparar det i Dokument\Petanque-app\Utskrifter
ipcMain.on("visa-pdf", async (h, namn) => {
  try {
    const dit = path.join(mapp(), "Utskrifter");
    fs.mkdirSync(dit, { recursive: true });
    const rent = String(namn).replace(/[<>:"/\\|?*]/g, "").trim().slice(0, 120) || "Dokument";
    const pdf = await fonster.webContents.printToPDF({ preferCSSPageSize: true, printBackground: false, pageSize: "A4" });
    // Är den gamla filen öppen i en PDF-läsare sparas en ny med siffra efter namnet
    let fil = path.join(dit, rent + ".pdf");
    for (let i = 2; i < 50; i++) {
      try { fs.writeFileSync(fil, pdf); break; } catch (fel) { fil = path.join(dit, `${rent} ${i}.pdf`); }
    }
    if (!process.env.PETANQUE_PROV) shell.openPath(fil);
  } catch (fel) { dialog.showErrorBox("Dokumentet kunde inte skapas", fel.message); }
});

// Manualen ligger inuti programmet. Den kopieras ut så att datorns PDF-läsare kan öppna den.
async function oppnaManual() {
  const fil = path.join(app.getPath("userData"), "Petanque-app manual.pdf");
  try { fs.writeFileSync(fil, fs.readFileSync(path.join(__dirname, "manual.pdf"))); }
  catch (fel) { if (!fs.existsSync(fil)) { dialog.showErrorBox("Manualen kunde inte öppnas", fel.message); return; } }
  if (process.env.PETANQUE_PROV) return;
  const fel = await shell.openPath(fil);
  if (fel) dialog.showErrorBox("Manualen kunde inte öppnas", "Kontrollera att datorn har ett program som kan visa PDF-filer.\n\n" + fel);
}
ipcMain.on("oppna-manual", oppnaManual);

// Menyvalen skickas till programmets sida, som använder samma funktioner som knapparna
const val = (label, vad, accelerator) => ({ label, accelerator, click: () => { if (fonster) fonster.webContents.send("meny", vad); } });
const linje = { type: "separator" };
const oppnaMapp = dir => { fs.mkdirSync(dir, { recursive: true }); shell.openPath(dir); };

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: "&Arkiv", submenu: [val("Ny tävling", "gor:nyTavling", "CmdOrCtrl+N"), val("Öppna tävling", "vy:tavling", "CmdOrCtrl+O"), linje,
    val("Spara säkerhetskopia", "gor:sparaFil", "CmdOrCtrl+S"), val("Öppna säkerhetskopia", "gor:aterstallFil"),
    { label: "Öppna mappen med säkerhetskopior", click: () => oppnaMapp(mapp()) }, linje, { label: "Avsluta", role: "quit" }] },
  { label: "&Redigera", submenu: [val("Byt spelare", "gor:bytSpelare"), linje, { label: "Klipp ut", role: "cut" }, { label: "Kopiera", role: "copy" }, { label: "Klistra in", role: "paste" }, { label: "Markera allt", role: "selectAll" }] },
  { label: "&Visa", submenu: [val("Skapa lag", "vy:lag", "CmdOrCtrl+1"), val("Lotta lag", "vy:lotta", "CmdOrCtrl+2"), val("Grundspelet", "vy:omgangar", "CmdOrCtrl+3"), val("Ställning", "vy:stallning", "CmdOrCtrl+4"), val("Slutspelet", "vy:slutspel", "CmdOrCtrl+5"), val("Klocka", "gor:klocka", "CmdOrCtrl+K"), linje, val("Beräkna nästa omgång", "gor:nastaOmgang", "CmdOrCtrl+L"), linje,
    { label: "Större text", role: "zoomIn", accelerator: "CmdOrCtrl+Plus" }, { label: "Mindre text", role: "zoomOut" }, { label: "Normal storlek", role: "resetZoom" }, { label: "Helskärm", role: "togglefullscreen" }] },
  { label: "&Skapa dokument", submenu: [val("Alla dokument", "vy:dokument", "CmdOrCtrl+P"), { label: "Öppna mappen för skapade dokument", click: () => oppnaMapp(path.join(mapp(), "Utskrifter")) }] },
  { label: "&Importera", submenu: [val("Deltagarlista", "gor:importLag"), val("Ranking", "gor:importRanking"), val("Licensregister", "gor:importRegister")] },
  { label: "&Hjälp", submenu: [val("Snabbhjälp", "vy:hjalp", "F1"), { label: "Manual (PDF)", click: oppnaManual }, linje, { label: "Version " + app.getVersion(), enabled: false }] }
]));

// Programmet ska aldrig använda internet: ingen ordlista hämtas och alla webbadresser stoppas
app.commandLine.appendSwitch("disable-background-networking");
app.commandLine.appendSwitch("disable-component-update");
app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND");
app.commandLine.appendSwitch("no-proxy-server");

app.whenReady().then(() => {
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (d, svar) => svar({ cancel: true }));
  oppna();
});
app.on("window-all-closed", () => app.quit());
