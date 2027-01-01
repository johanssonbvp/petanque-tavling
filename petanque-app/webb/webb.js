/* ============================================================
   WEBBVERSIONEN – det som bara behövs när appen ligger på en
   webbadress. Filen finns inte med i Windowsprogrammet.
   ============================================================ */

// Be webbläsaren att inte rensa tävlingarna när den behöver plats
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// En prick vid Säkerhet visar att tävlingen har ändrats sedan Ni senast sparade en kopia som fil
const SPARAD = LAGRING + "-sparad";
const lasSparad = () => { try { return JSON.parse(localStorage.getItem(SPARAD) || "{}"); } catch (fel) { return {}; } };
const senastAndrad = t => t.logg.length ? t.logg[0].tid + t.logg[0].text : "";

function visaPaminnelse() {
  const t = tavling(), knapp = document.querySelector('nav [data-vy="sakerhet"]');
  const behovs = !!t && arLottad(t) && lasSparad()[t.id] !== senastAndrad(t);
  knapp.classList.toggle("osparad", behovs);
  knapp.title = behovs ? "Tävlingen har ändrats sedan Ni senast sparade en kopia som fil" : "";
}
document.addEventListener("click", e => {
  if (!e.target.closest('[data-gor="sparaFil"]')) return;
  const t = tavling(), alla = lasSparad();
  alla[t.id] = senastAndrad(t);
  try { localStorage.setItem(SPARAD, JSON.stringify(alla)); } catch (fel) { /* bara en påminnelse */ }
  visaPaminnelse();
});
setInterval(visaPaminnelse, 1000); visaPaminnelse();

// Hjälparen sw.js sparar appen i webbläsaren så att den fungerar utan internet.
// En ny version tas i bruk först när Ni trycker på knappen, aldrig mitt i en match.
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  let bytt = false;
  const fraga = ny => { $("nyversion").hidden = false; $("nyversion").onclick = () => { bytt = true; ny.postMessage("anvand"); }; };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (bytt) location.reload(); });
  navigator.serviceWorker.register("sw.js").then(r => {
    if (r.waiting && navigator.serviceWorker.controller) fraga(r.waiting);
    r.addEventListener("updatefound", () => {
      const ny = r.installing;
      ny.addEventListener("statechange", () => { if (ny.state === "installed" && navigator.serviceWorker.controller) fraga(ny); });
    });
    setInterval(() => r.update().catch(() => {}), 30 * 60000);
  }).catch(() => { /* appen fungerar ändå så länge det finns internet */ });
}
