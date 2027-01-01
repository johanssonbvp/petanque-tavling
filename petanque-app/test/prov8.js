// Provar Windowsskalet (i Linux): den löpande säkerhetskopian, vanliga kopior, omstart och klockmenyn
const { _electron } = require("playwright-core"), fs = require("fs"), path = require("path");
(async () => {
  const hem = "/tmp/hem8", rot = path.join(__dirname, "..");
  fs.rmSync(hem, { recursive: true, force: true }); fs.mkdirSync(hem, { recursive: true });
  const starta = async () => { const a = await _electron.launch({ args: ["--no-sandbox", rot], env: { ...process.env, HOME: hem, XDG_CONFIG_HOME: hem + "/.config", PETANQUE_PROV: "1" } }); const w = await a.firstWindow(); await w.waitForTimeout(500); return [a, w]; };
  let [a, w] = await starta(); const dok = path.join(await a.evaluate(({ app }) => app.getPath("documents")), "Petanque-app");
  const visa = () => fs.existsSync(dok) ? fs.readdirSync(dok) : [];
  await w.click("[data-gor=nyTavling]"); await w.fill("[data-falt=namn]", "Vår/klotet"); await w.keyboard.press("Tab");
  await w.evaluate(() => { andra("Lag", () => { for (let i = 0; i < 8; i++) laggTillLag({ spelare: [{ namn: "Spelare " + i, licens: "", klubb: "A" + i }] }); }); });
  await w.click("nav [data-vy=lotta]"); await w.click("[data-gor=lottaAllt]");
  await w.fill("#snabb", "1 13 4"); await w.keyboard.press("Enter"); await w.waitForTimeout(1900); console.log("efter resultat:", visa());
  const fil = visa().find(f => f.includes("senaste")); console.log("resultatet finns i filen:", /"p1": 13/.test(fs.readFileSync(path.join(dok, fil), "utf8")));
  await w.evaluate(() => { andra("Namn", () => { tavling().namn = "Nytt namn"; }); }); await w.waitForTimeout(1900); console.log("efter namnbyte:", visa());
  // Stäng direkt efter ett resultat, innan kopian hunnit sparas av sig själv
  await w.fill("#snabb", "2 13 11"); await w.keyboard.press("Enter"); await w.waitForTimeout(50);
  await a.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {}); await new Promise(r => setTimeout(r, 1500)); await a.close().catch(() => {});
  console.log("med vid stängning:", /"p2": 11/.test(fs.readFileSync(path.join(dok, visa().find(f => f.includes("senaste"))), "utf8")));
  [a, w] = await starta(); console.log("öppnas på:", await w.evaluate(() => vy), "| tävling:", await w.innerText("#namn"), "| resultat kvar:", await w.evaluate(() => tavling().omgangar[0].matcher.filter(arKlar).length));
  await a.evaluate(({ Menu }) => { Menu.getApplicationMenu().items.find(i => i.label === "&Visa").submenu.items.find(i => i.label === "Klocka").click(); }); await w.waitForTimeout(200); console.log("klocka via meny:", await w.locator("#klockruta[open]").count());
  await a.close();
})().catch(e => { console.error(e); process.exit(1); });
