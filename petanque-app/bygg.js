// Sätter ihop alla delar till en enda fil: ut/Petanque-app.html
// Kör med: node bygg.js
const fs = require("fs"), path = require("path");
const las = f => fs.readFileSync(path.join(__dirname, "kalla", f), "utf8").replace(/\r\n/g, "\n");

const blossom = `/* Färdig hjälpfunktion för att para ihop lag på bästa sätt.\n${las("blossom-LICENSE.txt").trim()}\n*/\nconst blossom = (function () {\nconst module = {};\n${las("blossom.js")}\nreturn module.exports;\n})();`;
const logik = ["logik.js", "slutspel.js", "pooler.js"].map(las).join("\n");
const app = ["excel.js", "byte.js", "tavlingsdag.js", "app.js"].map(las).join("\n");

let html = las("mall.html");
for (const [plats, kod] of [["/*STIL*/", las("stil.css")], ["/*BLOSSOM*/", blossom], ["/*LOGIK*/", logik], ["/*APP*/", app]]) {
  if (kod.includes("</script")) throw new Error("Koden får inte innehålla </script");
  html = html.split(plats).join(kod);
}
fs.mkdirSync(path.join(__dirname, "ut"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "ut", "Petanque-app.html"), html);
fs.writeFileSync(path.join(__dirname, "program", "index.html"), html);

// Webbversionen: samma app, men med stöd för att ligga på en webbadress
const webbfil = f => path.join(__dirname, "webb", f), ut = path.join(__dirname, "ut", "webb");
const version = require("./package.json").version, manual = path.join(__dirname, "program", "manual.pdf");
const huvud = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' data: blob:; connect-src 'self'">
<meta name="robots" content="noindex"><meta name="theme-color" content="#16242b">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="ikon-192.png"><link rel="apple-touch-icon" href="ikon-180.png">
<style>.osparad::after{content:"";display:inline-block;width:.6rem;height:.6rem;border-radius:50%;background:var(--gul);border:1px solid var(--text);margin-left:.5rem}
header.topp #nyversion{background:var(--gul);color:var(--text);font-weight:600}</style>
<script>window.webb = "${version}";</script>`;
const webb = html.replace("</title>", () => "</title>\n" + huvud)
  .replace('<button id="angra">', () => '<button id="nyversion" hidden>Ny version finns. Uppdatera</button>\n  <button id="angra">')
  // Sist på sidan. Mönstret träffar bara sidans eget slut, inte det som finns i publikskärmens kod.
  .replace(/<\/body>\s*<\/html>\s*$/, () => `<script>\n${fs.readFileSync(webbfil("webb.js"), "utf8")}\n</script>\n</body>\n</html>\n`);
if (!webb.includes("serviceWorker")) throw new Error("Webbkoden kom inte med");
fs.rmSync(ut, { recursive: true, force: true }); fs.mkdirSync(ut, { recursive: true });
fs.writeFileSync(path.join(ut, "index.html"), webb);
["manifest.webmanifest", "ikon-180.png", "ikon-192.png", "ikon-512.png", "README.md"].forEach(f => fs.copyFileSync(webbfil(f), path.join(ut, f)));
fs.copyFileSync(manual, path.join(ut, "manual.pdf"));
// Versionen är ett fingeravtryck av innehållet, så att webbläsaren märker varje ändring
const avtryck = require("crypto").createHash("sha256").update(webb).update(fs.readFileSync(manual)).digest("hex").slice(0, 10);
fs.writeFileSync(path.join(ut, "sw.js"), fs.readFileSync(webbfil("sw.js"), "utf8").replace("/*VERSION*/", avtryck));

// Reglerna sparas även för sig, så att testerna kan använda dem utan webbläsare
const namn = [...logik.matchAll(/^(?:async )?(?:function|const|let) ([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
fs.writeFileSync(path.join(__dirname, "test", "test-lib.js"), `${blossom}\n${logik}\nmodule.exports = { blossom, ${[...new Set(namn)].join(", ")} };`);
console.log("Klart: ut/Petanque-app.html och ut/webb");
