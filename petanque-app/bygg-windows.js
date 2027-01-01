// Gör installationsprogrammet: ut/windows/Petanque-app installation.exe
// Kör med: npm run exe
// På en annan dator än Windows används byggverktygets egen reservväg för att skapa
// avinstalleraren, samma väg som verktyget använder på Mac. Då behövs inte Wine.
if (process.platform !== "win32") require("app-builder-lib/out/util/macosVersion").isMacOsCatalina = () => true;
require("electron-builder").build({ win: ["nsis"], x64: true })
  .then(filer => console.log("Klart:", filer.filter(f => f.endsWith(".exe")).join(", ")))
  .catch(fel => { console.error(fel.message); process.exit(1); });
