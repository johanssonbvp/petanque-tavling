/* ============================================================
   PROGRAMMET – det som syns på skärmen och reagerar på klick.
   ============================================================ */

const LAGRING = "petanque-app-v1";          // namnet på platsen där allt sparas
const KOPIOR = "petanque-app-v1-kopior";    // automatiska säkerhetskopior
const $ = id => document.getElementById(id);

// "data" innehåller allt som sparas
let data = { tavlingar: [], aktiv: null, rankingar: {} };
let visaTavla = "alla", spelarregister = [], registerinfo = null, etikettstart = 1, sbfTill = 5;
let vy = "tavling", valdOmgang = null, bytLage = false, bytForsta = null;
let angraLista = [];                         // tidigare lägen, för ångra-knappen
let baraKvar = false, ordning = "bana", senasteRad = null;  // hur matcherna i grundspelet visas
let publikFonster = null, publikVisar = "vaxla", publikNu = 0;

const tavling = () => data.tavlingar.find(t => t.id === data.aktiv) || null;
const hittaLag = id => tavling().lag.find(l => l.id === id);

// Gör text ofarlig att visa (så att tecken som < inte tolkas som kod)
const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// E-postadress för frågor om programmet. Visas på hjälpsidan när den är ifylld.
const KONTAKT = "johansson.bvp@gmail.com";

const FORMER = { monrad: "Monrad", swiss: "Swiss-Buchholz", pool: "Poolspel", cirkel: "Cirkelpool",
  mayo: "Mayo-pool", direkt: "Direktutslagning", grupp: "Gruppspel" };
const KLASSER = ["Öppen", "Dam", "Junior", "Yngre junior", "Minior", "Veteran 55", "Veteran 65", "Veteran 75", "Annan"];
const LAGTYPER = ["Singel", "Dubbel", "Trippel", "Mixeddubbel", "Mixed trippel"];

/* ---------- Spara, ångra och logga ---------- */

function spara() {
  try { localStorage.setItem(LAGRING, JSON.stringify(data)); $("sparfel").hidden = true; }
  catch (fel) { $("sparfel").hidden = false; }
}

/* ---------- Rankinglistor, en per klass ---------- */

const RANKINGKLASSER = ["Öppen", "Dam", "Junior", "Veteran 55", "Veteran 65", "Veteran 75"];

// Äldre versioner hade bara en lista. Den räknas som Öppen.
function uppgraderaRanking() {
  data.rankingar = data.rankingar || {};
  if (data["ranking"] && Object.keys(data["ranking"]).length && !data.rankingar["Öppen"])
    data.rankingar["Öppen"] = { ranking: data["ranking"], info: String(data.rankingInfo || "").replace(/^Rankinglista: |\.$/g, "") };
  delete data["ranking"]; delete data.rankingInfo;
}

// Gissar klass efter filens namn, till exempel "RankingV65.csv"
function gissaRankingklass(namn) {
  const n = namn.toLowerCase();
  return /dam/.test(n) ? "Dam" : /jun/.test(n) ? "Junior" : /55/.test(n) ? "Veteran 55" : /65/.test(n) ? "Veteran 65" : /75/.test(n) ? "Veteran 75" : "Öppen";
}

// Vilken lista tävlingen använder: den valda, annars klassens egen, annars Öppen
function rankingklass(t) {
  if (t.rankingval && data.rankingar[t.rankingval]) return t.rankingval;
  const egen = /unior/.test(t.klass) ? "Junior" : t.klass;
  return data.rankingar[egen] ? egen : data.rankingar["Öppen"] ? "Öppen" : null;
}

function rankinglista() {
  const k = tavling() && rankingklass(tavling());
  return k ? data.rankingar[k].ranking : {};
}

function rankingtext(t) {
  const finns = RANKINGKLASSER.filter(k => data.rankingar[k]), nu = rankingklass(t);
  if (!nu) return "Ingen rankinglista är importerad ännu.";
  const egen = RANKINGKLASSER.includes(t.klass) && t.klass !== nu && !t.rankingval;
  return `<label>Rankinglista <select data-falt="rankingval">${val(finns.map(k => [k, k]), nu)}</select></label> ${esc(data.rankingar[nu].info)}. Lagets ranking är summan av spelarnas poäng.${egen ? ` <b>Ingen lista för ${esc(t.klass)} är importerad.</b>` : ""}`;
}

// Lägger till uppgifter som saknas i tävlingar från äldre versioner
function komplettera(t) {
  const standard = { grupper: [], antalGrupper: 4, spVal: [{ namn: "A", antal: 8, brons: false }], slutspel: null,
    tidsspel: false, antalBanor: 0, ledare: "", domare: "", avprickning: false, avgift: 0, pooler: [], antalPooler: null, banorPerPool: 1, forlorareUt: false, spEgen: false, plats: "", bannamn: false, perBana: 1, rankingval: "", friSeed: false };
  // Resultat från äldre versioner räknas som godkända även om inget lag har 13
  if (t.tidsspel === undefined) allaLagrade({ pooler: [], omgangar: [], ...t }).forEach(m => { if (arKlar(m)) m.okej = resultattext(m); });
  Object.keys(standard).forEach(k => { if (t[k] === undefined || t[k] === null) t[k] = standard[k]; });
  if (arLottad(t)) numrera(t);
  return t;
}

function lasSparat() {
  try {
    const text = localStorage.getItem(LAGRING);
    if (text) data = Object.assign(data, JSON.parse(text));
    uppgraderaRanking();
    data.tavlingar.forEach(komplettera);
    spelarregister = JSON.parse(localStorage.getItem(LAGRING + "-spelare") || "[]");
    registerinfo = JSON.parse(localStorage.getItem(LAGRING + "-licensfil") || "null");
    // Öppna samma sida som när programmet stängdes
    const plats = JSON.parse(localStorage.getItem(LAGRING + "-vy") || "{}");
    if (tavling() && plats.vy) { vy = plats.vy; valdOmgang = plats.omgang ?? null; ordning = plats.ordning || "bana"; }
  } catch (fel) { $("sparfel").hidden = false; }
}

// Alla ändringar går genom den här funktionen. Den sparar läget före ändringen
// (för ångra), gör ändringen, skriver i loggen och ritar om. Bara de tävlingar som
// ändras sparas, så att Ångra aldrig påverkar en annan tävling än den som visas.
// Med "steg" kan två ändringar i samma match räknas som en enda.
function andra(beskrivning, gor, ritaOm = true, steg = {}) {
  const aktiv = data.aktiv, fore = new Map(data.tavlingar.map((x, i) => [x.id, { x, plats: i }]));
  const aktivText = tavling() ? JSON.stringify(tavling()) : null, ranking = { ...data.rankingar }, bannamn = data.bannamn;
  gor();
  // Lag som har utgått ger walkover, och matcher som väntar får en bana när någon blir ledig
  const nu = tavling();
  let nyaBanor = [];
  if (nu && arLottad(nu)) {
    if (nu.lag.some(l => l.utgatt) || allaLagrade(nu).some(m => m.wo)) raknaWalkover(nu);
    nyaBanor = delaLedigaBanor(nu);
  }
  const ihop = steg.slaIhop && angraLista.length && angraLista.at(-1).nyckel === steg.nyckel;
  if (!ihop) {
    const andringar = [];
    // Tävlingar som har tagits bort, ersatts eller kommit till
    fore.forEach(({ x, plats }, id) => { if (!data.tavlingar.includes(x)) andringar.push({ id, plats, text: id === aktiv ? aktivText : JSON.stringify(x), borta: !data.tavlingar.some(y => y.id === id) }); });
    data.tavlingar.forEach(x => { if (!fore.has(x.id)) andringar.push({ id: x.id, text: null }); });
    if (!andringar.length && aktivText) andringar.push({ id: aktiv, plats: fore.get(aktiv).plats, text: aktivText });
    angraLista.push({ nyckel: steg.nyckel, foreResultat: steg.foreResultat, aktiv, andringar,
      ranking: Object.keys(data.rankingar).filter(k => data.rankingar[k] !== ranking[k]).map(k => [k, ranking[k]]),
      bannamn: data.bannamn !== bannamn ? [bannamn] : null });
    if (angraLista.length > 200) angraLista.shift();
  }
  const text = typeof beskrivning === "function" ? beskrivning() : beskrivning, t = tavling();
  angraLista.at(-1).beskrivning = text;
  if (t) {
    if (ihop) t.logg.shift();
    t.logg.unshift({ tid: new Date().toISOString(), text });
    t.logg = t.logg.slice(0, 300);
  }
  spara(); lopandeKopia();
  if (ritaOm) { rita(); return; }
  ritaTopp(); ritaPublik();
  if (nyaBanor.length) {
    visaBanor();
    if (vy === "omgangar" && !arPool(nu) && nu.omgangar[valdOmgang]) nu.omgangar[valdOmgang].matcher.forEach(m => uppdateraRad(nu.omgangar[valdOmgang], m));
    besked(nyaBanor.map(l => `Bana ${l.m.bana}: ${lagLogg(l.lag1)} – ${lagLogg(l.lag2)}`).join("\n"));
  }
}

// Den senaste ändringen som hör till tävlingen som visas. En borttagen tävling går alltid att få tillbaka.
const attAngra = () => angraLista.findLastIndex(a => a.andringar.some(x => x.borta || x.id === data.aktiv));

function angra() {
  const i = attAngra();
  if (i < 0) return;
  const [a] = angraLista.splice(i, 1);
  a.andringar.forEach(x => {
    const nu = data.tavlingar.findIndex(y => y.id === x.id);
    if (x.text === null) { if (nu >= 0) data.tavlingar.splice(nu, 1); }
    else if (nu >= 0) data.tavlingar[nu] = JSON.parse(x.text);
    else data.tavlingar.splice(x.plats, 0, JSON.parse(x.text));
  });
  a.ranking.forEach(([k, v]) => { if (v) data.rankingar[k] = v; else delete data.rankingar[k]; });
  if (a.bannamn) data.bannamn = a.bannamn[0];
  if (a.andringar.some(x => x.text === null || x.borta)) data.aktiv = a.aktiv;
  if (!tavling()) data.aktiv = null;
  bytLage = false; bytForsta = null;
  spara(); lopandeKopia(); rita(); besked(`Ångrade: ${a.beskrivning}`);
}

// Sparar ett resultat. Första och andra poängen i samma match blir ett enda steg att ångra och en rad i loggen.
function sparaResultat(m, text, gor) {
  const sista = angraLista.at(-1), slaIhop = !arKlar(m) && !!sista && sista.nyckel === m.id && attAngra() === angraLista.length - 1, varKlar = arKlar(m);
  const foreResultat = slaIhop ? sista.foreResultat : harPoang(m) ? resultattext(m) : "";
  andra(() => text(foreResultat && foreResultat !== resultattext(m) ? `${foreResultat} ändrat till ${resultattext(m)}` : resultattext(m)), () => { gor(); delete m.wo; }, false, { nyckel: m.id, slaIhop, foreResultat });
  // I former som lottas en enda gång sparas en kopia vart tionde resultat
  const t = tavling(), antal = allaLagrade(t).filter(x => arKlar(x) && x.lag2 !== null).length;
  if (!varKlar && arKlar(m) && antal % 10 === 0 && (!["monrad", "swiss"].includes(t.form) || t.slutspel)) sakerhetskopia(`Efter ${antal} resultat`);
}

// I Windowsprogrammet hålls en fil med det senaste läget uppdaterad medan Ni arbetar
let kopiaTid = null;
function lopandeKopia() {
  if (!window.datorn) return;
  clearTimeout(kopiaTid); kopiaTid = setTimeout(sparaLopande, 1500);
}
function sparaLopande() {
  clearTimeout(kopiaTid); kopiaTid = null;
  const t = tavling();
  if (t && t.lag.length) window.datorn.sparaLopande(t.id, filnamn(t), filtext(t));
}
window.addEventListener("beforeunload", () => { if (kopiaTid) sparaLopande(); });

// Sparar en automatisk kopia, de tio senaste behålls
function sakerhetskopia(text) {
  try {
    const lista = JSON.parse(localStorage.getItem(KOPIOR) || "[]");
    lista.unshift({ tid: new Date().toISOString(), text, tavling: tavling() });
    localStorage.setItem(KOPIOR, JSON.stringify(lista.slice(0, 10)));
    // I Windowsprogrammet sparas kopian dessutom som en fil i Dokument
    if (window.datorn) window.datorn.sparaKopia(filnamn(tavling()), filtext(tavling()));
  } catch (fel) { $("sparfel").hidden = false; }
}

/* ---------- Rutor och meddelanden ---------- */

let beskedTid;
function besked(text) {
  $("besked").textContent = text; $("besked").hidden = false;
  clearTimeout(beskedTid);
  beskedTid = setTimeout(() => { $("besked").hidden = true; }, 6000);
}

// Visar en ruta med valfria knappar. Svaret är värdet på knappen som trycktes.
function valruta(rubrik, text, knappar) {
  return new Promise(svar => {
    const d = $("fraga");
    d.innerHTML = `<h2>${esc(rubrik)}</h2><p>${esc(text)}</p><div class="knappar">${knappar.map(([v, namn, huvud]) =>
      `<button value="${v}" class="${huvud ? "huvud" : ""}">${esc(namn)}</button>`).join("")}</div>`;
    d.returnValue = "nej";
    d.onclick = e => { if (e.target.value) d.close(e.target.value); };
    d.onclose = () => svar(d.returnValue);
    d.showModal();
  });
}

// Visar en fråga. Svaret blir sant om användaren trycker på ja-knappen.
async function fraga(rubrik, text, ja = "Fortsätt", nej = "Avbryt") {
  return await valruta(rubrik, text, [...(nej ? [["nej", nej]] : []), ["ja", ja, true]]) === "ja";
}

/* ---------- Rita skärmen ---------- */

function rita() {
  const t = tavling();
  if (!t && !["tavling", "hjalp"].includes(vy)) vy = "tavling";
  ritaTopp();
  try { localStorage.setItem(LAGRING + "-vy", JSON.stringify({ vy, omgang: valdOmgang, ordning })); } catch (fel) { /* inte viktigt */ }
  $("innehall").classList.toggle("bred", !!t && ((vy === "slutspel" && !!t.slutspel) || (vy === "omgangar" && arPool(t))));
  $("innehall").innerHTML = { tavling: vyTavling, lag: vyLag, lotta: vyLotta, omgangar: vyOmgangar, stallning: vyStallning,
    slutspel: vySlutspel, dokument: vyDokument, sakerhet: vySakerhet, hjalp: vyHjalp }[vy]();
  if (t && ["omgangar", "slutspel"].includes(vy)) uppdateraTavlor();   // fyller i texterna vid varje match
  ritaPublik();
}

function ritaTopp() {
  const t = tavling();
  $("namn").textContent = t ? t.namn : "Petanque-app";
  $("under").textContent = t
    ? [t.datum, t.plats, t.klass, t.lagtyp, FORMER[t.form], t.lag.filter(l => !l.utgatt).length + " lag"].filter(Boolean).join(" · ")
    : "Skapa eller öppna en tävling";
  const i = attAngra();
  $("angra").disabled = i < 0;
  $("angra").title = i < 0 ? "" : "Ångra: " + angraLista[i].beskrivning;
  document.querySelectorAll("nav [data-vy]").forEach(b => {
    b.disabled = !t && !["tavling", "hjalp"].includes(b.dataset.vy);
    if (b.dataset.vy === vy) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  // Under knapparna Grundspelet och Slutspelet väljs omgång och slutspel
  const rundor = t && !arPool(t) && vy === "omgangar" && t.omgangar.length > 1;
  $("valjOmgang").hidden = !rundor;
  if (rundor) {
    if (valdOmgang === null || valdOmgang >= t.omgangar.length) valdOmgang = aktuellOmgang(t);
    $("valjOmgang").innerHTML = t.omgangar.map((o, i) => `<option value="${i}" ${i === valdOmgang ? "selected" : ""}>Omgång ${i + 1}${omgangKlar(o) ? " ✓" : ""}</option>`).join("");
  }
  const tavlor = t && t.slutspel && vy === "slutspel" && t.slutspel.tavlor.length > 1;
  $("valjSlutspel").hidden = !tavlor;
  if (tavlor) $("valjSlutspel").innerHTML = val([["alla", "Alla slutspel"], ...t.slutspel.tavlor.map(x => [x.id, x.namn + "-slutspel"])], visaTavla);
  $("publik").disabled = !t || !arLottad(t);
}

const val = (lista, valt) => lista.map(([v, n]) =>
  `<option value="${esc(v)}" ${v === valt ? "selected" : ""}>${esc(n)}</option>`).join("");

/* ----- Vy: Tävling ----- */
function vyTavling() {
  const t = tavling();
  const lista = data.tavlingar.map(x => `<tr><td><b>${esc(x.namn)}</b><br><span class="dov liten">${esc(x.datum)} · ${FORMER[x.form]} · ${x.lag.length} lag</span></td>
    <td class="tal">${x.id === data.aktiv ? '<span class="dov">Öppen nu</span>' : `<button data-gor="oppna" data-id="${x.id}">Öppna</button>`}
    <button class="lank" data-gor="kopieraTavling" data-id="${x.id}">Kopiera</button><button class="lank" data-gor="taBortTavling" data-id="${x.id}">Ta bort</button></td></tr>`).join("");
  let s = `<div class="rubrik"><h2>Tävlingar</h2><button class="huvud" data-gor="nyTavling">Ny tävling</button></div>`;
  s += lista ? `<div class="tabellram" style="margin-bottom:1.5rem"><table><tbody>${lista}</tbody></table></div>`
    : `<div class="ruta">Det finns inga tävlingar ännu. Tryck på <b>Ny tävling</b> för att börja.</div>`;
  if (!t) return s;
  const last = arLottad(t);
  s += `<div class="rubrik"><h2>Tävlingsinformation</h2></div><div class="ruta">
    <div class="falt">
      <label>Namn<input data-falt="namn" value="${esc(t.namn)}"></label>
      <label>Plats<input data-falt="plats" value="${esc(t.plats)}"></label>
      <label>Datum<input type="date" data-falt="datum" value="${esc(t.datum)}"></label>
      <label>Typ av tävling<select data-falt="form" ${last ? "disabled" : ""}>${val(Object.entries(FORMER), t.form)}</select>
        <small>${last ? "Låst eftersom tävlingen är lottad." : FORMTEXT[t.form]}</small></label>
      <label>Klass<select data-falt="klass">${val(KLASSER.map(k => [k, k]), t.klass)}</select></label>
      <label>Lagtyp<select data-falt="lagtyp">${val(LAGTYPER.map(k => [k, k]), t.lagtyp)}</select></label>
      <label>Tävlingsledare<input data-falt="ledare" value="${esc(t.ledare)}"></label>
      <label>Huvuddomare<input data-falt="domare" value="${esc(t.domare)}"></label>
    </div></div>
    <div class="ruta"><label class="val" style="margin-top:0"><input type="checkbox" data-falt="bannamn" ${t.bannamn ? "checked" : ""}><span>Använd namn i stället för bannummer på utskrifterna</span></label>
      ${t.bannamn ? `<label class="hel">Namnsatta banor<textarea id="bannamn" rows="6" placeholder="Bana 1&#10;Bana 2">${esc((data.bannamn || []).join("\n"))}</textarea><small class="dov">Skriv ett namn per rad. Första raden är bana 1. Namnen gäller för alla tävlingar.</small></label>` : ""}</div>
    <div class="knappar"><button class="huvud" data-gor="gaTill" data-vart="lag">Vidare till Skapa lag</button></div>`;
  return s;
}

const FORMTEXT = {
  monrad: "Ett bestämt antal omgångar. Vinster, klotdifferens och ställningen omgången före avgör placeringen.",
  swiss: "Som Monrad, men motståndet lottas inom samma antal vinster och Buchholz avgör före klotdifferens.",
  pool: "Pooler med fyra lag. Ettan har vunnit två matcher, tvåan utses i en skiljematch.",
  cirkel: "Som poolspel, men skiljematchen spelas mot ett lag från poolen före.",
  mayo: "Pooler med fyra lag och två matcher per lag, utan skiljematch.",
  direkt: "Vinnarna i första omgången går till A-slutspel och förlorarna till B-slutspel eller ut.",
  grupp: "Alla möter alla i gruppen."
};

/* ----- Vy: Lag ----- */
function vyLag() {
  const t = tavling(), startad = arLottad(t);
  const lag = t.lag.slice().sort((a, b) =>
    lagranking(b, rankinglista()) - lagranking(a, rankinglista()) || lagnamn(a).localeCompare(lagnamn(b), "sv"));
  const rader = lag.map(l => `<tr class="${l.utgatt ? "utgatt" : ""}">
    ${startad ? `<td class="tal"><b>${l.nr || "–"}</b></td>` : `<td><button class="stjarna" data-gor="seeda" data-id="${l.id}" aria-pressed="${!!l.seedad}" aria-label="Seeda ${esc(lagnamn(l))}">${l.seedad ? "★" + Number(l.seedad) : "☆"}</button></td>`}
    <td>${l.namn ? `<b class="spelare">${esc(l.namn)}</b>` : ""}${l.spelare.map(s => `<span class="spelare">${esc(s.namn)}<span class="klubb">${esc(s.klubb)}</span></span>`).join("")}</td>
    ${t.avprickning ? prickceller(l) : ""}<td class="tal">${lagranking(l, rankinglista())}</td><td class="dolj">${esc(l.telefon)}</td>
    <td class="tal">${l.utgatt ? "" : `<button class="lank" data-gor="bytSpelare" data-id="${l.id}">Byt spelare</button>`}<button class="lank" data-gor="redigeraLag" data-id="${l.id}">Ändra</button>${startad
      ? `<button class="lank" data-gor="utga" data-id="${l.id}">${l.utgatt ? "Återinför" : "Utgår"}</button>`
      : `<button class="lank" data-gor="taBortLag" data-id="${l.id}">Ta bort</button>`}</td></tr>`).join("");
  return `<div class="rubrik"><h2>Lag <span class="dov">(${t.lag.length})</span></h2><div class="knappar">
      <button data-gor="importLag">Importera deltagarlista</button><button data-gor="importRanking">Importera ranking</button><button data-gor="importRegister">Importera licensregister</button>
      ${t.lag.length ? `<button data-gor="avprickning" aria-pressed="${t.avprickning}">${t.avprickning ? "Dölj avprickning" : "Pricka av lag"}</button>` : ""}<button class="huvud" data-gor="nyttLag">Lägg till lag</button></div></div>
    <p class="dov liten">${rankingtext(t)}${registerinfo ? `<br>Licensregister: ${esc(registerinfo.fil)}, ${registerinfo.antal} licenser, importerat ${new Date(registerinfo.tid).toLocaleDateString("sv-SE")}.` : ""}</p>
    ${t.avprickning && rader ? avprickningsruta(t) : ""}
    ${rader ? `<div class="tabellram"><table><thead><tr>${startad ? `<th class="tal">Lag nr</th>` : "<th>Seedat</th>"}<th>Lag</th>${t.avprickning ? "<th>På plats</th><th>Betalt</th>" : ""}<th class="tal">Ranking</th><th class="dolj">Telefon</th><th></th></tr></thead><tbody>${rader}</tbody></table></div>`
      : `<div class="ruta">Inga lag ännu. Hämta filen från SBF Online med <b>Importera deltagarlista</b>, eller lägg till lagen för hand.</div>`}
    ${t.lag.length > 1 && !startad ? `<div class="knappar" style="margin-top:1rem"><button class="huvud" data-gor="gaTill" data-vart="lotta">Vidare till Lotta lag</button></div>` : ""}`;
}

/* ----- Vy: Omgångar ----- */
function vyOmgangar() {
  const t = tavling(), n = t.omgangar.length;
  if (arPool(t) && t.pooler.length) return vyPooler(t);
  if (!n) return `<h2>Grundspelet</h2><div class="ruta" style="margin-top:1rem"><p style="margin-top:0">Tävlingen är inte lottad ännu.</p><button class="huvud" data-gor="gaTill" data-vart="lotta">Till Lotta lag</button></div>`;
  if (valdOmgang === null || valdOmgang >= n) valdOmgang = aktuellOmgang(t);
  const o = t.omgangar[valdOmgang], senaste = valdOmgang === n - 1, grupp = t.form === "grupp", klar = grupp ? grundspelKlart(t) : omgangKlar(o);
  const orord = (grupp ? t.omgangar.flatMap(x => x.matcher) : o.matcher).every(m => !m.lag2 || !harPoang(m)) && (!t.slutspel || t.form === "direkt");
  if ((!senaste && !grupp) || !orord) { bytLage = false; bytForsta = null; }
  const antalKlara = o.matcher.filter(arKlar).length;
  const lista = ordning === "bana" ? banordning(o.matcher) : o.matcher, kvar = o.matcher.length - antalKlara;
  return `<div class="omgval">${t.omgangar.map((x, i) => `<button data-gor="visaOmgang" data-n="${i}" aria-pressed="${i === valdOmgang}">Omgång ${i + 1}${omgangKlar(x) ? " ✓" : ""}</button>`).join("")}</div>
    <div class="fast"><div class="rubrik"><h2>Omgång ${o.nr} av ${maxOmgangar(t)} <span class="dov" id="raknare">${antalKlara} av ${o.matcher.length} klara</span></h2>
      <div class="knappar">${senaste && !grupp && n < maxOmgangar(t) ? `<button class="huvud" id="nasta" data-gor="lotta" ${klar ? "" : "disabled"}>Beräkna nästa omgång</button>` : ""}
      ${senaste && n >= maxOmgangar(t) ? `<button class="huvud" id="nasta" data-gor="${t.form === "direkt" ? "tillSlutspel" : "tillStallning"}" ${klar ? "" : "disabled"}>${t.form === "direkt" ? "Till slutspelet" : "Visa ställning"}</button>` : ""}</div></div>
      ${snabbruta()}</div>
    <div class="rubrik verktyg"><div class="knappar"><button data-gor="filter" data-v="alla" aria-pressed="${!baraKvar}">Alla</button><button data-gor="filter" data-v="kvar" aria-pressed="${baraKvar}">Återstår (<span id="antalKvar">${kvar}</span>)</button>
        <label>Ordning <select id="ordning">${val([["bana", "Bana"], ["lottning", "Lottning"]], ordning)}</select></label></div>
      <div class="knappar"><button data-gor="bytSpelare">Byt spelare</button>${(senaste || grupp) && orord ? `<button data-gor="byt" aria-pressed="${bytLage}">${bytLage ? "Avsluta byte" : "Byt lag"}</button>` : ""}<button data-gor="skrivMatcher">Skriv ut matcher</button><button data-gor="skrivLappar">Resultatlappar</button></div></div>
    ${bytLage ? `<div class="info">Tryck på två lag som ska byta plats med varandra.</div>` : ""}
    ${grupp && orord ? `<div class="gruppkort">${t.grupper.map(g => `<div class="ruta"><h3>Grupp ${g.namn}</h3>${g.lag.map(id => bytbartLag(id)).join("")}</div>`).join("")}</div>` : ""}
    ${o.ommoten ? `<div class="info fel">${o.ommoten} match${o.ommoten > 1 ? "er" : ""} i den här omgången har spelats tidigare. Det fanns ingen lottning utan upprepade möten.</div>` : ""}
    <div class="tabellram ${baraKvar ? "barakvar" : ""}">${lista.map(ritaMatch).join("")}</div>
    <div class="rubrik efter">${!bytLage ? `<span class="dov liten">Tips: tryck på det vinnande lagets namn för att fylla i 13 poäng.</span>` : "<span></span>"}
      <div class="knappar">${(senaste || grupp) && !harPekare(t) ? (grupp ? `<button class="fara" data-gor="taBortOmgang">Ta bort lottningen</button>` : `<button class="fara" data-gor="omOmgang">Beräkna om omgång</button><button class="fara" data-gor="taBortOmgang">Ta bort omgång</button>`) : ""}</div></div>`;
}

// Första omgången som inte är färdig, annars den sista
function aktuellOmgang(t) {
  const i = t.omgangar.findIndex(o => !omgangKlar(o));
  return i < 0 ? t.omgangar.length - 1 : i;
}

// Ett lag som kan bytas mot ett annat, genom att dras eller tryckas på
function bytbartLag(id) {
  return `<button class="bytlag ${bytForsta === id ? "vald" : ""}" draggable="true" data-gor="bytlag" data-id="${id}">${lagText(id)}</button>`;
}

function gruppstorlekar(lag, grupper) {
  const min = Math.floor(lag / grupper), fler = lag % grupper;
  return [fler ? `${fler} med ${min + 1} lag` : "", `${grupper - fler} med ${min} lag`].filter(Boolean).join(" och ");
}

/* ----- Vy: Lotta lag ----- */
function vyLotta() {
  const t = tavling(), lag = t.lag.filter(l => !l.utgatt).length;
  const minst = minstaLag(t);
  if (arLottad(t)) return `<div class="rubrik"><h2>Lotta lag</h2></div><div class="ruta"><p style="margin-top:0">Tävlingen är lottad. Ni hittar matcherna under <b>Grundspelet</b>.</p>
    <div class="knappar"><button class="huvud" data-gor="gaTill" data-vart="omgangar">Till Grundspelet</button><button class="fara" data-gor="borjaOm">Ta bort lottningen och börja om</button></div></div>
    <div class="ruta"><div class="falt">${harPekare(t) || t.form === "grupp" ? "" : `<label>Antal omgångar<input type="number" min="${t.omgangar.length}" max="20" data-falt="antalOmgangar" value="${t.antalOmgangar}"></label>`}${banfalt(t)}</div></div>`;
  const seedade = t.lag.filter(l => l.seedad && !l.utgatt).length;
  let egna = "", hinder = lag < minst ? `Lägg till minst ${minst} lag innan Ni lottar.` : "";
  if (t.form === "monrad" || t.form === "swiss") egna = `
    <label>Antal omgångar<input type="number" min="1" max="20" data-falt="antalOmgangar" value="${t.antalOmgangar}">${hinder ? "" : `<small>Med ${lag} lag behövs minst ${Math.ceil(Math.log2(lag))} omgångar för att högst ett lag ska vara obesegrat.</small>`}</label>
    ${t.form === "swiss" ? `<label>Buchholz vid vakant motstånd<select data-falt="vakantRegel">${val([["ingen", "Inga Buchholzpoäng"], ["lagst", "Räknas som lägst rankade laget"]], t.vakantRegel)}</select><small>Vakant ger alltid vinst med 13–7.</small></label>` : ""}`;
  if (t.form === "grupp" && !hinder) { const max = Math.floor(lag / 2), g = Math.min(t.antalGrupper, max);
    egna = `<label>Antal grupper<input type="number" min="1" max="${max}" data-falt="antalGrupper" value="${g}"><small>${lag} lag ger ${g === 1 ? `en grupp med ${lag} lag` : `${g} grupper: ${gruppstorlekar(lag, g)}`}.${grupprad(lag, g)}</small></label>`; }
  if (arPool(t) && !hinder) { const g = poolantal(t), n = g.antal, vak = n * 4 - lag;
    egna = `<label>Antal pooler<input type="number" min="${g.min}" max="${g.max}" data-falt="antalPooler" value="${n}"><small>${lag} lag ger ${n} pooler${vak ? ` med ${vak} vakant${vak > 1 ? "a platser" : " plats"}` : ""}.</small></label>
      <label>Banor per pool<select data-falt="banorPerPool">${val([["1", "1 bana"], ["2", "2 banor"]], String(t.banorPerPool))}</select><small>Pool 1 får första banan, pool 2 nästa och så vidare.</small></label>`; }
  if (t.form === "direkt") egna = `<label>Förlorare i omgång 1<select data-falt="forlorareUt">${val([["nej", "Går till B-slutspel"], ["ja", "Slås ut"]], t.forlorareUt ? "ja" : "nej")}</select>${hinder ? "" : `<small>${direktrad(t, lag)}</small>`}</label>`;
  return `<div class="rubrik"><h2>Lotta lag <span class="dov">(${lag})</span></h2><button class="huvud" data-gor="lottaAllt" ${hinder || slutspelsfel(t) ? "disabled" : ""}>Lotta</button></div>
    ${hinder ? `<div class="info">${hinder}</div>` : ""}
    <div class="ruta"><h3>Seedning</h3><p class="dov" style="margin:.3rem 0 .7rem">${seedade ? `${seedade} lag är seedade.` : "Inga lag är seedade."} Automatisk seedning använder rankinglistan. Manuell seedning gör Ni med stjärnorna under Skapa lag, i turordning.</p>
      <div class="knappar">${[0, 2, 4, 8].map(n => `<button data-gor="foreslaSeed" data-n="${n}">${n ? "Seeda " + n : "Ingen"}</button>`).join("")}</div></div>
    <div class="ruta"><h3>${FORMER[t.form]}</h3><div class="falt" style="margin-top:.8rem">${egna}
      <label>Första banans nummer<input type="number" min="1" max="200" data-falt="forstaBana" value="${t.forstaBana}"></label>
      ${arPool(t) ? "" : `<label>Matcher per bana<select data-falt="perBana">${val([["1", "En"], ["2", "Två, till exempel 1A och 1B"]], String(t.perBana))}</select><small>Gäller grundspelet.</small></label>`}
      ${banfalt(t)}</div>
      <label class="val"><input type="checkbox" data-falt="undvikKlubb" ${t.undvikKlubb ? "checked" : ""}><span>${t.form === "grupp" || arPool(t) ? `Undvik att lag från samma klubb hamnar i samma ${t.form === "grupp" ? "grupp" : "pool"}` : "Undvik möten mellan lag från samma klubb i första omgången"}</span></label>
      ${t.form === "monrad" || t.form === "swiss" ? `<label class="val"><input type="checkbox" data-falt="ommoteSista" ${t.ommoteSista ? "checked" : ""}><span>Tillåt att lag möts igen i sista omgången<br><span class="dov liten">När rutan är tom möts samma lag bara igen om det inte finns någon annan möjlighet.</span></span></label>` : ""}</div>
    ${arPool(t) && !hinder ? `<h2>Slutspel</h2><div style="margin-top:.8rem">${slutspelsruta(t)}</div>` : ""}
    ${t.form === "direkt" ? `<div class="ruta"><h3>Slutspel</h3><div class="falt" style="margin-top:.8rem">${seedningsval(t)}</div>${["A", ...(t.forlorareUt ? [] : ["B"])].map((n, i) => `<label class="val"><input type="checkbox" data-brons="${i}" ${t.spVal[i] && t.spVal[i].brons ? "checked" : ""}><span>Match om tredje pris i ${n}-slutspel</span></label>`).join("")}</div>` : ""}`;
}

// Antalet banor som finns. Räcker de inte får matcherna vänta.
const banfalt = t => `<label>Antal banor<input type="number" min="0" max="200" data-falt="antalBanor" value="${t.antalBanor}"><small>0 = alla matcher får en egen bana. Anger Ni ett antal får de som väntar en bana när en blir ledig.${arPool(t) ? " Gäller slutspelet." : ""}</small></label>`;

// Råd när grupperna blir olika stora
function grupprad(lag, g) {
  if (lag % g === 0) return "";
  const jamna = [];
  for (let x = 1; x <= lag / 3; x++) if (lag % x === 0 && lag / x <= 8) jamna.push(x);
  const forslag = jamna.sort((a, b) => Math.abs(a - g) - Math.abs(b - g)).slice(0, 2).sort((a, b) => a - b);
  return ` Lagen i de mindre grupperna spelar en match mindre.${forslag.length ? ` Jämnt blir det med ${forslag.map(x => x === 1 ? "en enda grupp" : `${x} grupper om ${lag / x}`).join(" eller ")}.` : ""}`;
}

// Råd när slutspelen vid direktutslagning inte går jämnt upp
function direktrad(t, lag) {
  const a = Math.ceil(lag / 2), storlek = 2 ** Math.ceil(Math.log2(a)), direkt = storlek - a;
  return (lag % 2 ? `Ett lag står över i omgång 1.${t.forlorareUt ? "" : " Förlorar det sin första match i A går det till B."} ` : "")
    + (direkt ? `${direkt} lag går direkt till andra omgången i A-slutspelet. Det går jämnt upp med 8, 16, 32 eller 64 lag.` : "");
}

function poolantal(t) {
  const lag = t.lag.filter(l => !l.utgatt).length, g = poolgranser(lag);
  // Cirkelpool behöver minst två pooler
  if (t.form === "cirkel") g.min = Math.max(2, g.min);
  return { ...g, antal: Math.min(g.max, Math.max(g.min, t.antalPooler || g.min)) };
}

// Förslag till slutspel efter pooler: 1:or och 2:or till A, övriga till B
function poolforslag(t) {
  const rader = slutspelsrader(t), a = rader.filter(r => r.gruppplats <= 2).length, b = rader.length - a;
  return [{ namn: "A", antal: a, brons: false }, ...(b > 1 ? [{ namn: "B", antal: b, brons: false }] : [])];
}

// De platser som kan gå till slutspel. Innan poolerna är lottade görs en provlottning,
// eftersom antalet 1:or, 2:or, 3:or och 4:or då blir detsamma.
function slutspelsrader(t) {
  if (arPool(t) && !t.pooler.length) {
    if (t.lag.filter(l => !l.utgatt).length < 3) return [];
    const prov = { ...t }; prov.pooler = lottaPooler(prov, poolantal(t).antal); return pekarordning(prov);
  }
  return arLottad(t) ? kvalordning(t) : t.lag.filter(l => !l.utgatt).map(l => ({ lag: l }));
}

const spInstallning = t => arPool(t) && !t.spEgen ? poolforslag(t) : t.spVal;

function slutspelsfel(t) {
  if (t.form === "direkt") return "";
  const summa = spInstallning(t).reduce((s, v) => s + v.antal, 0), finns = slutspelsrader(t).length;
  return arPool(t) && summa > finns ? `Ni har valt ${summa} platser till slutspel, men det finns bara ${finns} lag.` : "";
}

function lagText(v) {
  if (v === VAKANT) return "Vakant";
  if (arPekare(v)) { const id = skapaLosare(tavling())(v); return id ? lagText(id) : `<span class="dov">${platstext(v)}</span>`; }
  const l = hittaLag(v);
  return (l.nr ? `<span class="nr">${l.nr}</span> ` : "") + esc(lagnamn(l));
}

// Text för en slutspelsplats som ännu inte är avgjord
function platstext(v) {
  const [typ, a, b] = v.split(":");
  if (typ === "P") return `${b}:an i pool ${a}`;
  const nr = tavling().omgangar[0].matcher.findIndex(m => m.id === a) + 1;
  const m = tavling().omgangar[0].matcher[nr - 1];
  if (typ === "S" && m && !m.lag2) return `${lagnamn(hittaLag(m.lag1))}, vid förlust i A`;
  return `${typ === "V" ? "Vinnaren" : "Förloraren"} i match ${nr}`;
}

// Samma sak som ren text, till loggen
function lagLogg(v) {
  if (!v) return "?";
  if (v === VAKANT) return "Vakant";
  if (!arPekare(v)) return lagnamn(hittaLag(v));
  const id = skapaLosare(tavling())(v);
  return id && id !== VAKANT ? lagnamn(hittaLag(id)) : platstext(v);
}

function matchStatus(m) {
  if (!m.lag2) return ["Vakant", false];
  if (m.wo) return ["Walkover", false];
  if (arKlar(m)) return saknar13(tavling(), m) ? ["Inget lag har 13", true] : ["Klar", false];
  if (m.p1 !== null && m.p1 === m.p2) return ["Oavgjort går inte", true];
  return [m.bana || !tavling().antalBanor ? "" : "Väntar på bana", false];
}

// Knapp för att lägga in ett sent anmält lag på en vakant plats
function vakansknapp(match, pool, plats) {
  const t = tavling(), senaste = t.omgangar[t.omgangar.length - 1];
  if (!oplacerade(t).length || (match && (!senaste || !senaste.matcher.some(m => m.id === match)))) return "";
  return `<button class="lank" data-gor="fyllVakans" ${match ? `data-match="${match}"` : `data-pool="${pool}" data-plats="${plats}"`}>Vakant – lägg till lag</button>`;
}

function ritaMatch(m) {
  const [text, fel] = matchStatus(m), klar = arKlar(m);
  const knapp = (id, sida, vann) => `<button class="lagknapp ${sida} ${vann ? "vann" : ""} ${bytForsta === id ? "vald" : ""}" data-gor="lagtryck" data-id="${id}" data-match="${m.id}">${lagText(id)}</button>`;
  if (!m.lag2) return `<div class="match klar"><span class="bana">–</span>${knapp(m.lag1, "a", true)}<span>13 – 7</span>${vakansknapp(m.id) || `<span class="dov" style="padding-left:.5rem">Vakant</span>`}<span class="status"></span></div>`;
  const ruta = (falt, id) => `<input inputmode="numeric" maxlength="2" autocomplete="off" data-match="${m.id}" data-poang="${falt}" value="${m[falt] ?? ""}" aria-label="Poäng för ${esc(lagnamn(hittaLag(id)))}">`;
  return `<div class="match ${klar ? "klar" : ""} ${senasteRad === m.id ? "senast" : ""}" data-rad="${m.id}"><span class="bana"><small>Bana</small><input class="banval" maxlength="4" autocomplete="off" data-spm="${m.id}" data-bana="1" aria-label="Bana" value="${m.bana ?? ""}">${m.grupp ? `<small>Grupp ${m.grupp}</small>` : ""}</span>
    ${knapp(m.lag1, "a", klar && m.p1 > m.p2)}<span class="poang">${ruta("p1", m.lag1)}<span>–</span>${ruta("p2", m.lag2)}</span>
    ${knapp(m.lag2, "b", klar && m.p2 > m.p1)}<span class="status ${fel ? "fel" : ""}">${text}</span></div>`;
}

// Uppdaterar bara en matchrad, så att markören stannar kvar i rutan
function uppdateraRad(omgang, m) {
  const rad = document.querySelector(`[data-rad="${m.id}"]`);
  if (!rad) return;
  const klar = arKlar(m), [text, fel] = matchStatus(m);
  // Den senast ifyllda matchen syns även när bara återstående matcher visas
  if (klar && !rad.classList.contains("klar")) { senasteRad = m.id; document.querySelectorAll(".match.senast").forEach(r => r.classList.remove("senast")); rad.classList.add("senast"); }
  rad.classList.toggle("klar", klar);
  rad.querySelector(".lagknapp.a").classList.toggle("vann", klar && m.p1 > m.p2);
  rad.querySelector(".lagknapp.b").classList.toggle("vann", klar && m.p2 > m.p1);
  rad.querySelector(".status").textContent = text;
  rad.querySelector(".status").classList.toggle("fel", fel);
  rad.querySelectorAll("[data-poang]").forEach(i => { i.value = m[i.dataset.poang] ?? ""; i.classList.remove("fel"); });
  $("raknare").textContent = `${omgang.matcher.filter(arKlar).length} av ${omgang.matcher.length} klara`;
  if ($("antalKvar")) $("antalKvar").textContent = omgang.matcher.filter(x => !arKlar(x)).length;
  if ($("nasta")) $("nasta").disabled = tavling().form === "grupp" ? !grundspelKlart(tavling()) : !omgangKlar(omgang);
  const byt = document.querySelector('[data-gor="byt"]');
  const kort = document.querySelector(".gruppkort");
  if (kort) kort.hidden = true;
  if (byt) byt.hidden = omgang.matcher.some(x => x.lag2 && (x.p1 !== null || x.p2 !== null));
}

/* ----- Vy: Ställning ----- */
function stallningTabell(t, forUtskrift) {
  if (arPool(t)) return `<div class="gruppkort">${raknaPooler(t).map(p => `<div class="tabellram"><table><thead><tr><th class="tal">Plac.</th><th>Pool ${p.pool.nr}</th></tr></thead><tbody>${p.placeringar.map((id, i) => id === VAKANT ? "" :
    `<tr><td class="tal"><b>${i + 1}</b></td><td>${id ? lagText(id) + `<span class="klubb">${esc(klubbar(hittaLag(id)).join(", "))}</span>` : '<span class="dov">Inte klart</span>'}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div>`;
  if (t.form === "grupp") return `<div class="gruppkort">${gruppStallning(t).map(g => `<div class="tabellram"><table><thead><tr><th class="tal">Plats</th><th>Grupp ${g.namn}</th><th class="tal">Vinster</th><th class="tal">Diff</th></tr></thead>
    <tbody>${g.rader.map(r => `<tr class="${r.lag.utgatt ? "utgatt" : ""}"><td class="tal"><b>${r.plats}</b></td><td>${lagText(r.lag.id)}<span class="klubb">${esc(klubbar(r.lag).join(", "))}</span></td>
    <td class="tal"><b>${r.vinster}</b> av ${r.spelade}</td><td class="tal">${r.diff > 0 ? "+" : ""}${r.diff}${r.lottad && r.spelade ? " *" : ""}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div>`;
  const swiss = t.form === "swiss";
  return `<table><thead><tr><th class="tal">Plats</th><th>Lag</th><th class="tal">Vinster</th>
    ${swiss ? '<th class="tal" title="Motståndarnas vinster">BHN</th><th class="tal" title="Motståndarnas BHN">fBHN</th>' : ""}
    <th class="tal">Diff</th><th class="tal ${forUtskrift ? "" : "dolj"}">Klot</th></tr></thead><tbody>${raknaStallning(t).map(r => `<tr class="${r.lag.utgatt ? "utgatt" : ""}">
    <td class="tal"><b>${r.plats}</b></td><td>${lagText(r.lag.id)}<span class="klubb">${esc(klubbar(r.lag).join(", "))}</span></td>
    <td class="tal"><b>${r.vinster}</b> av ${r.spelade}</td>${swiss ? `<td class="tal">${r.bhn}</td><td class="tal">${r.fbhn}</td>` : ""}
    <td class="tal">${r.diff > 0 ? "+" : ""}${r.diff}</td><td class="tal ${forUtskrift ? "" : "dolj"}">${r.plus}–${r.minus}${r.lottad && r.spelade ? " *" : ""}</td></tr>`).join("")}</tbody></table>`;
}

function stallningRubrik(t) {
  if (arPool(t)) return grundspelKlart(t) ? "Placeringar i poolerna" : "Placeringar i poolerna, spel pågår";
  const klara = t.omgangar.filter(omgangKlar).length;
  return klara >= maxOmgangar(t) ? "Slutställning" : t.omgangar.length > klara
    ? `Ställning, omgång ${aktuellOmgang(t) + 1} pågår` : `Ställning efter omgång ${klara}`;
}

function vyStallning() {
  const t = tavling();
  if (t.form === "direkt") return `<h2>Ställning</h2><div class="ruta" style="margin-top:1rem"><p style="margin-top:0">Direktutslagning har ingen tabell. Resultaten finns under Slutspelet.</p><button class="huvud" data-gor="tillSlutspel">Till Slutspelet</button></div>`;
  if (!arLottad(t)) return `<h2>Ställning</h2><div class="ruta" style="margin-top:1rem">Ställningen visas när tävlingen är lottad.</div>`;
  const lottade = arPool(t) ? false : (t.form === "grupp" ? gruppStallning(t).flatMap(g => g.rader) : raknaStallning(t)).some(r => r.lottad && r.spelade);
  return `<div class="rubrik"><h2>${stallningRubrik(t)}</h2><div class="knappar"><button data-gor="skrivStallning">Skriv ut ställning</button>${grundspelKlart(t) ? `<button class="huvud" data-gor="tillSlutspel">Vidare till slutspel</button>` : ""}</div></div>
    ${t.form === "grupp" || arPool(t) ? stallningTabell(t) : `<div class="tabellram">${stallningTabell(t)}</div>`}
    ${t.form === "swiss" ? `<p class="dov liten">BHN = motståndarnas vinster. fBHN = motståndarnas BHN.</p>` : ""}
    ${lottade ? `<p class="dov liten">* Några lag är helt lika. Deras inbördes ordning är avgjord genom lott.</p>` : ""}`;
}

/* ----- Vy: Slutspel ----- */

// Beskriver vilka lag som går till ett slutspel, till exempel "alla 1:or och 2 bästa 2:or"
function kvaltext(t, start, antal, rader) {
  if (!rader.length || !rader[0].gruppplats) return `plats ${start + 1}–${start + antal}`;
  const delar = [], bit = rader.slice(start, start + antal);
  [...new Set(bit.map(r => r.gruppplats))].forEach(p => {
    const med = bit.filter(r => r.gruppplats === p).length, totalt = rader.filter(r => r.gruppplats === p).length;
    const fore = rader.slice(0, start).filter(r => r.gruppplats === p).length;
    delar.push(med === totalt ? `alla ${p}:or` : fore ? `${med} övriga ${p}:or` : arPool(t) ? `${med} av ${totalt} ${p}:or (lottas)` : `de ${med} bästa ${p}:orna`);
  });
  return delar.join(" och ");
}

// Val mellan strikt och friare seedning i slutspelet
function seedningsval(t) {
  return `<label>Seedning i slutspelet<select data-falt="friSeed">${val([["nej", "Strikt"], ["ja", "Friare"]], t.friSeed ? "ja" : "nej")}</select>
    <small>${t.friSeed ? "Lagen lottas parvis: 1:an med 2:an, 3:an med 4:an och så vidare." : "Lagen får fasta platser efter sin placering."}</small></label>`;
}

// Rutan där man väljer antal slutspel och hur många lag som går till varje
function slutspelsruta(t) {
  const alla = slutspelsrader(t), lag = alla.length, vald = spInstallning(t), summa = vald.reduce((s, v) => s + v.antal, 0);
  let start = 0;
  const rader = vald.map((v, i) => {
    let storlek = 2; while (storlek < v.antal) storlek *= 2;
    const fria = storlek - v.antal, text = kvaltext(t, start, v.antal, alla), utj = v.antal - storlek / 2;
    start += v.antal;
    return `<div class="spval"><label>Slutspel<input data-sp="namn" data-n="${i}" value="${esc(v.namn)}" maxlength="20"></label>
      <label>Antal lag<input type="number" min="2" max="128" data-sp="antal" data-n="${i}" value="${v.antal}"></label>
      <label class="val"><input type="checkbox" data-sp="brons" data-n="${i}" ${v.brons ? "checked" : ""}><span>Match om tredje pris</span></label>
      <span class="dov liten">${start <= lag ? `Går hit: ${text}. ` : ""}${fria ? `${utj} utjämningsmatch${utj > 1 ? "er" : ""}, och ${fria} lag går direkt vidare.` : "Inga utjämningsmatcher behövs."}</span></div>`;
  }).join("");
  return `<div class="ruta"><div class="falt"><label>Antal slutspel<input type="number" min="1" max="8" data-sp="antalSlutspel" value="${vald.length}"></label>${seedningsval(t)}</div>
    ${rader}<p style="margin-bottom:0"><b>${summa} av ${lag} lag</b> går till slutspel.${arPool(t) && t.spEgen ? ` <button class="lank" data-gor="spForslag">Återställ förslaget</button>` : ""}</p></div>
    ${summa > lag ? `<div class="info fel">Ni har valt ${summa} platser, men det finns bara ${lag} lag.</div>` : ""}
    <p class="dov liten">${t.form === "grupp" ? "Lag med samma placering i olika grupper jämförs med andel vinster och klotskillnad per match. Lag från samma grupp hålls isär så länge som möjligt."
      : arPool(t) ? "Lag från samma pool hålls isär så länge som möjligt. Lagen flyttas till slutspelet så snart placeringen i poolen är klar."
      : "Det högst placerade laget möter det lägst placerade, och så vidare."}</p>`;
}

function vySlutspel() {
  const t = tavling();
  if (t.slutspel) return vyTavlor(t);
  if (harPekare(t) && !arLottad(t)) return `<h2>Slutspelet</h2><div class="ruta" style="margin-top:1rem"><p style="margin-top:0">Slutspelet lottas samtidigt som grundspelet.</p><button class="huvud" data-gor="gaTill" data-vart="lotta">Till Lotta lag</button></div>`;
  const vantar = !harPekare(t) && !grundspelKlart(t), forManga = spInstallning(t).reduce((s, v) => s + v.antal, 0) > slutspelsrader(t).length;
  return `<div class="rubrik"><h2>Slutspelet</h2><button class="huvud" data-gor="lottaSlutspel" ${vantar || (forManga && t.form !== "direkt") ? "disabled" : ""}>Lotta slutspel</button></div>
    ${vantar ? `<div class="info">Slutspelet kan lottas när alla resultat i grundspelet är ifyllda. Ni kan ställa in det redan nu.</div>` : ""}
    ${t.form === "direkt" ? `<div class="ruta"><div class="falt">${seedningsval(t)}</div></div>` : slutspelsruta(t)}`;
}

/* ----- Pooler ----- */

function vyPooler(t) {
  const orord = !allaSpelmatcher(t).some(l => harPoang(l.m));
  if (!orord) { bytLage = false; bytForsta = null; }
  const klara = raknaPooler(t).filter(p => p.placeringar.every(Boolean)).length;
  return `<div class="fast"><div class="rubrik"><h2>Grundspelet <span class="dov" id="poolraknare">${klara} av ${t.pooler.length} pooler klara</span></h2><div class="knappar"><button class="huvud" data-gor="tillSlutspel">Till slutspelet</button></div></div>${snabbruta()}</div>
    <div class="rubrik verktyg"><div class="knappar"><button data-gor="filter" data-v="alla" aria-pressed="${!baraKvar}">Alla pooler</button><button data-gor="filter" data-v="kvar" aria-pressed="${baraKvar}">Pooler som återstår</button></div><div class="knappar">
      <button data-gor="bytSpelare">Byt spelare</button><button data-gor="skrivPooler">Poolblanketter</button>${orord ? `<button data-gor="byt" id="spbyt" aria-pressed="${bytLage}">${bytLage ? "Avsluta byte" : "Flytta lag"}</button>` : ""}</div></div>
    ${bytLage ? `<div class="info">Dra ett lag till ett annat, eller tryck på två lag, så byter de plats.</div>` : ""}
    ${oplacerade(t).length ? `<div class="info">${oplacerade(t).length} lag är inte inlottade: ${oplacerade(t).map(l => esc(lagnamn(l))).join(", ")}. Lägg in dem på en vakant plats.</div>` : ""}
    <div class="pooler">${raknaPooler(t).filter(p => !baraKvar || klara === t.pooler.length || !p.placeringar.every(Boolean)).map(p => ritaPool(t, p)).join("")}</div>
    <div class="rubrik efter"><span></span><button class="fara" data-gor="borjaOm">Ta bort lottningen</button></div>`;
}

function ritaPool(t, p) {
  const seed = p.pool.platser.map(id => id && hittaLag(id)).find(l => l && l.seedad);
  const rad = (l, i) => {
    const sida = (id, falt, plats) => {
      const v = i < 2 ? p.pool.platser[plats] : null;
      if (i < 2 && !v) return `<span class="lagnamn">${vakansknapp(null, p.pool.nr, plats) || '<span class="dov">Vakant</span>'}</span>`;
      return i < 2 && bytLage ? bytbartLag(v)
        : `<button class="lagnamn ${l.vinnare && l.vinnare === id && !l.vakant ? "vann" : ""}" data-gor="trycklag" data-spm="${l.m.id}" data-falt2="${falt}">${id ? lagText(id) : vantar}</button>`;
    };
    const ruta = falt => `<input inputmode="numeric" maxlength="2" autocomplete="off" data-spm="${l.m.id}" data-tpoang="${falt}" value="${l.m[falt] ?? ""}" ${matchSpelbar(l) ? "" : "disabled"} aria-label="Poäng">`;
    return `<h4>${poolmatchnamn(i)}${i === 4 && t.form === "cirkel" ? ` <span class="dov">mot pool ${(p.pool.nr + t.pooler.length - 2) % t.pooler.length + 1}</span>` : ""}</h4>
      <div class="pmatch ${statusklass(l)}" data-tm="${l.m.id}"><div class="plagen"><div class="trad" data-sida="p1">${sida(l.lag1, "p1", i * 2)}${ruta("p1")}</div><div class="trad" data-sida="p2">${sida(l.lag2, "p2", i * 2 + 1)}${ruta("p2")}</div><span class="status"></span></div>
      <label class="pbana">Bana<input class="banval" maxlength="4" autocomplete="off" data-spm="${l.m.id}" data-bana="1" value="${l.m.bana ?? ""}"></label></div>`;
  };
  return `<section class="pool"><h3>Pool ${p.pool.nr}${seed ? ` <span class="seed" title="Seedat lag i poolen">★${Number(seed.seedad)}</span>` : ""}</h3>${p.matcher.map(rad).join("")}
    <ol class="plac">${p.placeringar.map((id, i) => `<li data-plac="P:${p.pool.nr}:${i + 1}">${id ? lagText(id) : "–"}</li>`).join("")}</ol></section>`;
}

const matchSpelbar = l => riktigtLag(l.lag1) && riktigtLag(l.lag2);
// Färg efter läge: klar, redo att spelas eller väntar på lag
const statusklass = l => l.vakant || l.frilott ? "fri" : arKlar(l.m) && matchSpelbar(l) ? "klar" : matchSpelbar(l) ? "redo" : "vantar";

const vantar = '<span class="dov">Väntar på lag</span>';

function ritaTradmatch(tavla, x, redigerbar) {
  const { m } = x, plats = n => x.r === 0 ? tavla.platser[2 * x.i + n] : null;
  if (x.frilott) {
    const v = x.r === 0 ? plats(0) || plats(1) : x.vinnare;
    return `<div class="tmatch fri"><div class="trad">${redigerbar && x.r === 0 ? bytbartLag(v) : `<span class="lagnamn" ${x.r === 0 ? `data-fri="${v}"` : ""}>${v ? lagText(v) : vantar}</span>`}</div><span class="dov liten">Går direkt vidare</span></div>`;
  }
  const rad = (id, falt, n) => `<div class="trad" data-sida="${falt}">${redigerbar && x.r === 0 ? bytbartLag(plats(n)) : `<button class="lagnamn ${x.vinnare && x.vinnare === id ? "vann" : ""}" data-gor="trycklag" data-spm="${m.id}" data-falt2="${falt}" data-vantar="${plats(n) || ""}">${id ? lagText(id) : plats(n) ? lagText(plats(n)) : vantar}</button>`}
    <input inputmode="numeric" maxlength="2" autocomplete="off" data-spm="${m.id}" data-tpoang="${falt}" value="${m[falt] ?? ""}" ${matchSpelbar(x) ? "" : "disabled"} aria-label="Poäng"></div>`;
  return `<div class="tmatch ${statusklass(x)}" data-tm="${m.id}"><label class="liten dov">Bana <input class="banval" maxlength="4" autocomplete="off" data-spm="${m.id}" data-bana="1" value="${m.bana ?? ""}"></label> <label class="liten dov">Start <input class="tidval" maxlength="5" autocomplete="off" placeholder="tt:mm" data-spm="${m.id}" data-start="1" value="${m.start || ""}"></label>${rad(x.lag1, "p1", 0)}${rad(x.lag2, "p2", 1)}<span class="status"></span></div>`;
}

function vyTavlor(t) {
  const andrat = andratUnderlag(t);
  const namn = id => lagnamn(hittaLag(id));
  return `<div class="fast"><div class="rubrik"><h2>Slutspelet</h2><div class="knappar"><button data-gor="bytSpelare">Byt spelare</button><button data-gor="skrivSlutspel">Skriv ut slutspel</button><button data-gor="skrivSpLappar">Resultatlappar</button>
      ${t.slutspel.tavlor.some(orordTavla) ? `<button data-gor="byt" id="spbyt" aria-pressed="${bytLage}">${bytLage ? "Avsluta byte" : "Byt lag"}</button>` : ""}
      </div></div>${snabbruta()}</div>
    ${andrat.length ? `<div class="info fel"><b>Placeringarna i grundspelet har ändrats efter lottningen.</b><br>${andrat.map(a => `${esc(namn(a.ny))} ska ha platsen som ${esc(namn(a.gammal))} har nu.`).join("<br>")}
      <div style="margin-top:.6rem"><button class="huvud" data-gor="uppdateraSlutspel">Uppdatera slutspelet</button></div></div>` : ""}
    ${!harPekare(t) && !t.omgangar.every(omgangKlar) ? `<div class="info fel">Ett resultat i grundspelet saknas. Fyll i det så att placeringarna kan kontrolleras.</div>` : ""}
    ${bytLage ? `<div class="info">Dra ett lag till ett annat, eller tryck på två lag, så byter de plats. Det går tills slutspelet har fått sitt första resultat.</div>` : ""}
    ${t.slutspel.tavlor.filter(tv => visaTavla === "alla" || !t.slutspel.tavlor.some(x => x.id === visaTavla) || tv.id === visaTavla).map(tv => { const x = raknaTavla(tv, t), red = bytLage && orordTavla(tv); return `<section class="tavla" data-tavla="${tv.id}"><h3>${esc(tv.namn)}-slutspel</h3>
      <div class="trad-ram">${x.ronder.map((r, i) => `<div class="rond"><h4>${rondnamn(tv, i)}</h4><div class="rondmatcher">${r.map(m => ritaTradmatch(tv, m, red)).join("")}</div>
        ${x.brons && i === x.ronder.length - 1 ? `<h4>${rondnamn(tv, -1)}</h4>${ritaTradmatch(tv, x.brons, false)}` : ""}</div>`).join("")}</div>
      <div class="resultat">${ritaSlutresultat(tv)}</div></section>`; }).join("")}
    <div class="rubrik efter"><span></span><button class="fara" data-gor="taBortSlutspel">Skapa om slutspelet</button></div>`;
}

const orordTavla = tv => !allaMatcher(tv).some(harPoang);

function ritaSlutresultat(tv) {
  if (!raknaTavla(tv, tavling()).ronder.at(-1)[0].vinnare) return "";
  return `<h4>Slutresultat</h4><table>${slutresultat(tv, tavling()).map(([p, id]) => `<tr><td class="tal"><b>${p}</b></td><td>${lagText(id)}<span class="klubb">${esc(klubbar(hittaLag(id)).join(", "))}</span></td></tr>`).join("")}</table>`;
}

// Uppdaterar namn och poäng i slutspelet utan att rutorna byts ut,
// så att markören stannar där den är
function uppdateraTavlor() {
  const t = tavling();
  allaSpelmatcher(t).forEach(l => {
    const ruta = document.querySelector(`[data-tm="${l.m.id}"]`);
    if (!ruta) return;
    ruta.classList.remove("klar", "redo", "vantar", "fri"); ruta.classList.add(statusklass(l));
    [["p1", l.lag1], ["p2", l.lag2]].forEach(([falt, id]) => {
      const rad = ruta.querySelector(`[data-sida="${falt}"]`), knapp = rad.querySelector('[data-gor="trycklag"]'), inp = rad.querySelector("input");
      if (knapp) {
        const html = id ? lagText(id) : knapp.dataset.vantar ? lagText(knapp.dataset.vantar) : vantar;
        if (knapp.innerHTML !== html) knapp.innerHTML = html;
        knapp.classList.toggle("vann", !l.vakant && !!l.vinnare && l.vinnare === id);
      }
      inp.value = l.m[falt] ?? ""; inp.disabled = !matchSpelbar(l);
    });
    const lika = l.m.p1 !== null && l.m.p1 === l.m.p2, saknas = harPoang(l.m) && !matchSpelbar(l);
    const st = ruta.querySelector(".status");
    const utan13 = matchSpelbar(l) && saknar13(t, l.m);
    st.textContent = lika ? "Oavgjort går inte" : saknas ? "Resultatet före saknas" : utan13 ? "Inget lag har 13" : l.m.wo ? "Walkover" : t.antalBanor && !l.m.bana && matchSpelbar(l) && !arKlar(l.m) ? "Väntar på bana" : "";
    st.classList.toggle("fel", lika || saknas || utan13);
  });
  // Lag som går direkt vidare, och placeringarna under varje pool
  document.querySelectorAll("[data-fri]").forEach(e => { e.innerHTML = lagText(e.dataset.fri); });
  if (arPool(t)) {
    const los = skapaLosare(t);
    document.querySelectorAll("[data-plac]").forEach(e => { const id = los(e.dataset.plac); e.innerHTML = id ? lagText(id) : "–"; });
    if ($("poolraknare")) $("poolraknare").textContent = `${raknaPooler(t).filter(p => p.placeringar.every(Boolean)).length} av ${t.pooler.length} pooler klara`;
  }
  if (t.slutspel) t.slutspel.tavlor.forEach(tv => {
    const e = document.querySelector(`[data-tavla="${tv.id}"] .resultat`); if (e) e.innerHTML = ritaSlutresultat(tv);
  });
  if ($("spbyt")) $("spbyt").hidden = vy === "slutspel" ? !t.slutspel.tavlor.some(orordTavla) : allaSpelmatcher(t).some(l => harPoang(l.m));
}

// Hittar en match i pooler, slutspel eller direktutslagning
function hittaTradmatch(id) { return allaSpelmatcher(tavling()).find(l => l.m.id === id); }

// Frågar vad som ska hända med resultat som påverkas av en ändring
function fragaBerorda(rubrik, text, berorda) {
  const lista = berorda.slice(0, 8).map(l => `${l.namn}, ${l.m.p1 ?? "?"}–${l.m.p2 ?? "?"}`).join("\n") + (berorda.length > 8 ? `\noch ${berorda.length - 8} till` : "");
  return valruta(rubrik, `${text}\n\nDet påverkar resultat som redan är ifyllda:\n${lista}\n\nTöm dem om matcherna ska spelas om. Behåll dem om rätt lag spelade men fel resultat var ifyllt här.`,
    [["nej", "Avbryt"], ["behall", "Behåll resultaten"], ["tom", "Töm resultaten", true]]);
}

const allaLagrade = t => t.pooler.flatMap(p => p.matcher).concat(t.omgangar.flatMap(o => o.matcher), t.slutspel ? t.slutspel.tavlor.flatMap(allaMatcher) : []);

// Sparar poäng i pooler, slutspel och direktutslagning. Får senare spelade
// matcher andra lag av ändringen visas en fråga först.
async function sattTradpoang(id, falt, varde) {
  const l = hittaTradmatch(id), m = l.m, visa = () => { uppdateraTavlor(); if (l.grund) uppdateraRad(tavling().omgangar[0], m); };
  if (m[falt] === varde) { visa(); return; }
  const fore = { p1: m.p1, p2: m.p2 }, efter = { ...fore, [falt]: varde };
  const senast = arKlar(m) ? fore : m.godkand;      // det senaste fullständiga resultatet
  let berorda = [];
  if (senast && arKlar(efter)) {
    const med = (t, p) => { const x = allaLagrade(t).find(y => y.id === id); x.p1 = p.p1; x.p2 = p.p2; };
    const bas = JSON.parse(JSON.stringify(tavling())); med(bas, senast);
    berorda = berordaMatcher(bas, t => med(t, efter), id);
  }
  let svar = "behall";
  if (berorda.length) {
    const v = arKlar(efter) && (efter.p1 > efter.p2 ? l.lag1 : l.lag2);
    svar = await fragaBerorda("Matchen får en ny vinnare", `${lagLogg(v)} vinner nu matchen (${l.namn.toLowerCase()}).`, berorda);
  }
  if (svar === "nej") {
    // Gå tillbaka till det senaste fullständiga resultatet, utan att lämna ett halvt steg att ångra
    if (!arKlar(m)) {
      sparaResultat(m, () => `Avbröt en rättelse: ${l.namn}`, () => { m.p1 = senast.p1; m.p2 = senast.p2; });
      if (angraLista.at(-1).nyckel === id) { angraLista.pop(); ritaTopp(); }
    }
    visa(); return;
  }
  const rubrik = `${l.namn}: ${lagLogg(l.lag1)} – ${lagLogg(l.lag2)}`;
  sparaResultat(m, r => `${rubrik}, ${r}${svar === "tom" ? `. ${berorda.length} senare resultat tömdes` : ""}`, () => {
    if (!arKlar(efter) && senast) m.godkand = senast;
    m[falt] = varde;
    if (arKlar(m)) m.godkand = { p1: m.p1, p2: m.p2 };
    if (svar === "tom") { const idn = new Set(berorda.map(x => x.m.id)); allaLagrade(tavling()).filter(x => idn.has(x.id)).forEach(tomMatch); }
  });
  visa();
}

// Byter plats på två lag, i grupperna eller i slutspelet
function bytTvaLag(a, b) {
  bytForsta = null;
  if (!a || !b || a === b) { rita(); return; }
  const t = tavling(), byt = id => id === a ? b : id === b ? a : id;
  if (vy === "slutspel") {
    const har = id => t.slutspel.tavlor.find(tv => tv.platser.includes(id));
    if (![a, b].every(id => har(id) && orordTavla(har(id)))) { besked("Laget kan inte flyttas, eftersom slutspelet redan har ett resultat."); rita(); return; }
  }
  andra(`Bytte plats på ${lagLogg(a)} och ${lagLogg(b)}`, () => {
    if (vy === "slutspel") t.slutspel.tavlor.forEach(tv => { tv.platser = tv.platser.map(byt); });
    else {
      t.pooler.forEach(p => { p.platser = p.platser.map(byt); });
      t.grupper.forEach(g => { g.lag = g.lag.map(byt); });
      t.omgangar.forEach(o => o.matcher.forEach(m => { m.lag1 = byt(m.lag1); m.lag2 = byt(m.lag2); }));
    }
  });
  besked("Lagen har bytt plats.");
}

/* ----- Vy: Säkerhet ----- */
function vySakerhet() {
  const t = tavling();
  let kopior = [];
  try { kopior = JSON.parse(localStorage.getItem(KOPIOR) || "[]"); } catch (fel) { /* inga kopior att visa */ }
  const tid = x => new Date(x).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
  return `<div class="rubrik"><h2>Säkerhetskopior</h2><div class="knappar"><button data-gor="aterstallFil">Öppna kopia från fil</button><button class="huvud" data-gor="sparaFil">Spara kopia som fil</button></div></div>
    <div class="ruta"><p style="margin-top:0">${window.datorn ? "Allt sparas automatiskt. I mappen Dokument, Petanque-app, finns dessutom en fil med det senaste läget. Den uppdateras medan Ni arbetar. Kopior som inte skrivs över sparas vid varje lottning, och vart tionde resultat när alla matcher lottas på en gång." : "Allt sparas automatiskt i den här webbläsaren. Spara även en fil då och då, eftersom tävlingarna försvinner om webbläsarens data rensas."} Filen innehåller namn och telefonnummer, så förvara den säkert.</p>
    <h3>Automatiska kopior</h3>${kopior.length ? `<ul class="logg">${kopior.map((k, i) => `<li>${tid(k.tid)} · ${esc(k.tavling.namn)} · ${esc(k.text)} <button class="lank" data-gor="aterstallKopia" data-n="${i}">Återställ</button></li>`).join("")}</ul>`
      : `<p class="dov">Kopior sparas vid varje lottning. Lottas alla matcher på en gång sparas även en kopia vart tionde resultat.</p>`}</div>
    <h2>Ändringslogg</h2><div class="ruta" style="margin-top:1rem"><ul class="logg" style="margin:0">${t.logg.map(l => `<li><span class="dov">${tid(l.tid)}</span> ${esc(l.text)}</li>`).join("") || "<li>Inget har ändrats ännu.</li>"}</ul></div>`;
}

/* ---------- Publikskärm (ett eget fönster) ---------- */

function oppnaPublik() {
  publikFonster = window.open("", "petanque-publik", "width=1280,height=720");
  if (!publikFonster) { besked("Webbläsaren stoppade fönstret. Tillåt popup-fönster och försök igen."); return; }
  const d = publikFonster.document;
  d.open();
  d.write(`<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Publikskärm</title><style>
    *{box-sizing:border-box}html,body{margin:0;height:100%}
    body{background:#16242b;color:#fff;font-family:system-ui,"Segoe UI",sans-serif;display:flex;flex-direction:column;padding:2vh 2vw}
    header{display:flex;justify-content:space-between;align-items:baseline;gap:2vw;border-bottom:.6vh solid #f4bd1a;padding-bottom:1.2vh;margin-bottom:1vh}
    h1{font-size:4.4vh;margin:0}header span{font-size:2.8vh;color:#b9c8ce}
    #lista{flex:1;min-height:0;display:grid;grid-auto-flow:column;column-gap:3vw}
    .r{display:flex;align-items:center;gap:1vw;border-bottom:1px solid #3a4d56;min-width:0;font-size:var(--s)}
    .n{color:#f4bd1a;font-weight:700;min-width:2.2em;text-align:right;font-variant-numeric:tabular-nums}
    .l{flex:1;min-width:0;line-height:1.12;overflow:hidden}.l i{font-style:normal;color:#b9c8ce;font-size:.8em;margin-left:.4em}
    .l>span,.l.e{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.p{font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}.d{color:#b9c8ce;font-weight:400;margin-left:.6em}
    .v{font-weight:700}.nr{display:none}
    header div{flex:1}#k{font-size:5.2vh;color:#f4bd1a;font-variant-numeric:tabular-nums;white-space:nowrap}#storklocka{grid-column:1/-1;grid-row:1/-1;place-self:center;font-size:26vw;font-weight:700;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums}.ute #storklocka{font-size:13vw;color:#f4bd1a}.ute #k{background:#f4bd1a;color:#16242b;padding:0 1vw;border-radius:.6vh}
    .grupper{display:grid!important;grid-auto-flow:row!important;gap:1.5vh 2vw}.grupper section{min-width:0;display:flex;flex-direction:column}.grupper h2{font-size:calc(var(--s)*1.05);margin:0;color:#f4bd1a}.grupper .r{flex:1;max-height:7vh}
    .tradet{display:flex!important;gap:1.6vw}.kol{flex:1;min-width:0;display:flex;flex-direction:column}.kol h2{font-size:2.2vh;color:#f4bd1a;margin:.4vh 0}.kol>div{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-around}
    .kol>div.brons{flex:0 0 auto}.tm{background:#22353e;border-left:.4vh solid #6c8089;padding:.35vh .7vw}.tm .r{border:0}.tm .r+.r{border-top:1px solid #3a4d56}</style></head><body><header><h1 id="t"></h1><div></div><b id="k"></b><span id="u"></span></header><div id="lista"></div></body></html>`);
  d.close();
  ritaPublik();
}

function ritaPublik() {
  if (!publikFonster || publikFonster.closed) return;
  const t = tavling(), d = publikFonster.document;
  if (!t || !arLottad(t) || !d.getElementById("lista")) return;
  const lista = d.getElementById("lista"), bilder = publikbilder(t);
  const bild = bilder[publikNu % bilder.length], visa = bild.typ, o = t.omgangar[aktuellOmgang(t)];
  d.getElementById("t").textContent = t.namn;
  lista.className = ""; lista.removeAttribute("style");
  if (visa === "klocka") { lista.innerHTML = '<div id="storklocka"></div>'; d.getElementById("u").textContent = ""; visaKlocka(); return; }
  if (visa === "tavla") { ritaPublikTavla(t, d, lista, bild.tavla); return; }
  if (visa === "stallning" && (t.form === "grupp" || arPool(t))) { ritaPublikGrupper(t, d, lista); return; }
  let rader;
  if (visa === "spelbara") {
    // Matcher i pooler och slutspel som kan spelas nu
    rader = spelbaraNu(t).slice(0, 24).map(l => `<div class="r"><span class="n">${l.m.bana ?? "–"}</span><span class="l"><span>${esc(kortnamn(hittaLag(l.lag1)))}</span><span>${esc(kortnamn(hittaLag(l.lag2)))}</span></span><span class="p"><span class="d">${l.m.start ? "kl. " + l.m.start + " · " : ""}${l.pool ? "Pool " + l.pool : esc(l.tavla.namn) + "-slutspel"}</span></span></div>`);
    if (!rader.length) rader = ['<div class="r"><span class="l"><span>Inga matcher väntar just nu</span></span></div>'];
  } else if (visa === "matcher") {
    rader = banordning(o.matcher).map(m => {
      const klar = arKlar(m), namn = (id, vann) => `<span class="${vann ? "v" : ""}">${lagText(id)}</span>`;
      return `<div class="r"><span class="n">${m.bana ?? "–"}</span><span class="l">${namn(m.lag1, klar && m.p1 > m.p2)}${m.lag2 ? namn(m.lag2, klar && m.p2 > m.p1) : "<span>Vakant</span>"}</span><span class="p">${klar ? m.p1 + "<br>" + m.p2 : ""}</span></div>`;
    });
  } else {
    rader = raknaStallning(t).filter(r => !r.lag.utgatt).map(r => `<div class="r"><span class="n">${r.plats}</span><span class="l e">${esc(lagnamn(r.lag))}<i>${esc(klubbar(r.lag).join(", "))}</i></span>
      <span class="p">${r.vinster}<span class="d">${t.form === "swiss" ? "B " + r.bhn + " · " : ""}${r.diff > 0 ? "+" : ""}${r.diff}</span></span></div>`);
  }
  // Fler än åtta rader delas upp i två spalter. Textens storlek följer antalet rader.
  const spalter = rader.length > 8 ? 2 : 1, hojd = Math.ceil(rader.length / spalter);
  lista.style.gridTemplateColumns = `repeat(${spalter},minmax(0,1fr))`;
  lista.style.gridTemplateRows = `repeat(${hojd},minmax(0,1fr))`;
  lista.style.setProperty("--s", Math.min(3.5, 84 / hojd * (visa === "stallning" ? .45 : .33)) + "vh");
  lista.innerHTML = rader.join("");
  d.getElementById("u").textContent = visa === "spelbara" ? "Matcher att spela nu" : visa === "matcher" ? `Omgång ${o.nr} · bana och lag` : stallningRubrik(t);
}

const spelbaraNu = t => allaSpelmatcher(t).filter(l => l.spelbar && !l.grund && matchSpelbar(l) && !arKlar(l.m));

// Vilka bilder publikskärmen ska visa just nu
function publikbilder(t) {
  const tavlor = t.slutspel ? t.slutspel.tavlor.map(tavla => ({ typ: "tavla", tavla })) : [];
  const grundKlart = grundspelKlart(t), nu = arPool(t) || (t.slutspel && grundKlart);
  const matcher = [{ typ: nu ? "spelbara" : "matcher" }], stallning = t.form === "direkt" ? [] : [{ typ: "stallning" }];
  if (publikVisar === "klocka") return [{ typ: "klocka" }];
  if (publikVisar === "matcher") return matcher;
  if (publikVisar === "stallning" && stallning.length) return stallning;
  if (publikVisar === "slutspel" && tavlor.length) return tavlor;
  if (t.slutspel && grundKlart) return [...(spelbaraNu(t).length ? matcher : []), ...tavlor];
  return [...matcher, ...stallning, ...(harPekare(t) ? tavlor : [])];
}

function ritaPublikGrupper(t, d, lista) {
  const g = arPool(t) ? raknaPooler(t).map(p => ({ namn: "Pool " + p.pool.nr, rader: p.placeringar.map((id, i) => ({ plats: i + 1, id })).filter(x => x.id !== VAKANT) }))
    : gruppStallning(t).map(x => ({ namn: "Grupp " + x.namn, rader: x.rader })), spalter = g.length <= 1 ? 1 : g.length <= 4 ? 2 : g.length <= 9 ? 3 : 4;
  const rader = Math.ceil(g.length / spalter), flest = Math.max(...g.map(x => x.rader.length));
  lista.className = "grupper";
  lista.style.gridTemplateColumns = `repeat(${spalter},minmax(0,1fr))`;
  lista.style.setProperty("--s", Math.min(3.2, 80 / rader / (flest + 1.3) * .5, 9 / spalter) + "vh");
  lista.innerHTML = g.map(x => `<section><h2>${x.namn}</h2>${x.rader.map(r => `<div class="r"><span class="n" style="min-width:1.2em">${r.plats}</span><span class="l e">${r.lag ? esc(kortnamn(r.lag)) : r.id ? esc(kortnamn(hittaLag(r.id))) : "–"}</span><span class="p">${r.lag ? `${r.vinster}<span class="d">${r.diff > 0 ? "+" : ""}${r.diff}</span>` : ""}</span></div>`).join("")}</section>`).join("");
  d.getElementById("u").textContent = stallningRubrik(t);
}

// Kort namn till publikskärmen: "P. Johansson / S. Johansson"
function kortnamn(lag) {
  return lag.namn || lag.spelare.map(s => {
    const [forst, ...rest] = s.namn.split(" ");
    return rest.length ? forst[0] + ". " + rest.join(" ") : forst;
  }).join(" / ");
}

function ritaPublikTavla(t, d, lista, tv) {
  const x = raknaTavla(tv, t);
  const text = (l, id, n) => { const v = id || (l.r === 0 ? tv.platser[2 * l.i + n] : null); return riktigtLag(v) && !arPekare(v) ? esc(kortnamn(hittaLag(v))) : arPekare(v) ? platstext(v) : v === VAKANT ? "Vakant" : "–"; };
  lista.className = "tradet";
  lista.style.setProperty("--s", Math.min(2.5, 76 / x.ronder[0].length / 2 * .55, 9 / x.ronder.length) + "vh");
  const ruta = l => `<div class="tm">${(l.frilott ? [[l.vinnare, "p1", l.r === 0 && !tv.platser[2 * l.i] ? 1 : 0]] : [[l.lag1, "p1", 0], [l.lag2, "p2", 1]]).map(([id, f, n]) =>
    `<div class="r"><span class="l e ${l.vinnare && l.vinnare === id ? "v" : ""}">${text(l, id, n)}</span><span class="p">${arKlar(l.m) ? l.m[f] : f === "p1" && l.m.bana && !l.frilott ? `<span class="d">${l.m.start ? l.m.start + " · " : ""}Bana ${l.m.bana}</span>` : ""}</span></div>`).join("")}</div>`;
  lista.innerHTML = x.ronder.map((r, i) => `<div class="kol"><h2>${rondnamn(tv, i)}</h2><div>${r.map(ruta).join("")}</div>${x.brons && i === x.ronder.length - 1 ? `<h2>${rondnamn(tv, -1)}</h2><div class="brons">${ruta(x.brons)}</div>` : ""}</div>`).join("");
  d.getElementById("u").textContent = `${tv.namn}-slutspel`;
}

// Byter bild på publikskärmen var femtonde sekund
setInterval(() => { publikNu++; ritaPublik(); }, 15000);

/* ---------- Dokument och utskrifter ---------- */

// Namnet på en bana, till exempel "Bana 4" eller en sponsors namn
function bannamnet(n, kort) {
  const t = tavling(), eget = t.bannamn && (data.bannamn || [])[parseInt(n, 10) - 1];
  return eget ? esc(eget) + (/[A-D]$/.test(n) ? " " + String(n).slice(-1) : "") : !n ? (kort ? "–" : "Bana ____") : kort ? String(n) : "Bana " + n;
}

const utskriftsrubrik = (t, under) => `<h1>${esc(t.namn)}</h1><p class="sub">${esc([t.datum, t.plats, t.klass, t.lagtyp, under].filter(Boolean).join(" · "))}</p>`;
const tabell = (rubriker, rader) => `<table><thead><tr>${rubriker.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rader.map(x => `<tr>${x.map(y => `<td>${y}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const sida = html => `<div class="sida">${html}</div>`;
const liggande = "<style>@page{size:A4 landscape}</style>";

// En resultatlapp att klippa ut och ge till lagen
const lapp = (t, text, bana, lag1, lag2) => `<div class="lapp"><b>${esc(t.namn)}</b> · ${esc(text)} · <b>${bannamnet(bana)}</b>
  ${[lag1, lag2].map(id => `<div class="rad"><span>${lagText(id)}</span><span class="box"></span></div>`).join("")}</div>`;

// Var ett lag börjar: pool eller grupp och första banan
function startinfo(t, id) {
  const p = t.pooler.find(x => x.platser.includes(id)), g = t.grupper.find(x => x.lag.includes(id));
  const m = p ? p.matcher[p.platser.indexOf(id) < 2 ? 0 : 1] : (t.omgangar[0] ? t.omgangar[0].matcher.find(x => x.lag1 === id || x.lag2 === id) : null);
  return { plats: p ? "Pool " + p.nr : g ? "Grupp " + g.namn : "", bana: m && m.bana ? bannamnet(m.bana) : "" };
}

const matchruta = (text, bana, lag1, lag2) => `<div class="bmatch"><div class="bhuvud"><b>${text}</b><span>${bannamnet(bana)}</span></div>
  ${[lag1, lag2].map(x => `<div class="rad"><span>${x}</span><span class="box"></span></div>`).join("")}</div>`;

// Slutspelet ritat som ett träd
function schemaHtml(t, tv) {
  const x = raknaTavla(tv, t), plats = (l, n) => l.r === 0 ? tv.platser[2 * l.i + n] : null;
  const rad = (l, id, falt, n) => `<div class="srad ${l.vinnare && l.vinnare === id && !l.frilott ? "vann" : ""}"><span>${id ? lagText(id) : plats(l, n) ? lagText(plats(l, n)) : "&nbsp;"}</span><b>${arKlar(l.m) && !l.frilott ? l.m[falt] : ""}</b></div>`;
  const ruta = l => l.frilott ? `<div class="smatch fri">${rad(l, l.vinnare, "p1", plats(l, 0) ? 0 : 1)}</div>`
    : `<div class="smatch"><small>${bannamnet(l.m.bana)}${l.m.start ? " · kl. " + l.m.start : ""}</small>${rad(l, l.lag1, "p1", 0)}${rad(l, l.lag2, "p2", 1)}</div>`;
  const stl = Math.max(6, Math.min(10, 150 / x.ronder[0].length / 2));
  return sida(`${utskriftsrubrik(t, tv.namn + "-slutspel")}<div class="schema" style="font-size:${stl}pt">${x.ronder.map((r, i) => `<div class="skol"><h3>${rondnamn(tv, i)}</h3><div class="srond">${r.map(ruta).join("")}</div>
    ${x.brons && i === x.ronder.length - 1 ? `<h3>${rondnamn(tv, -1)}</h3>${ruta(x.brons)}` : ""}</div>`).join("")}</div>`);
}

function placeringstabell(t, tv, till) {
  const rader = placeringslista(t, tv).filter(([p]) => p <= till);
  if (!rader.length) return "<p>Finalen är inte spelad ännu.</p>";
  const delad = p => rader.filter(x => x[0] === p).length;
  return tabell(["Plac.", "Spelare", "Licens", "Klubb"], rader.map(([p, , id]) => { const l = hittaLag(id), f = l.spelare; const lista = k => f.map(x => esc(x[k]) || "–").join("<br>");
    return [`<b>${p}${delad(p) > 1 ? `–${p + delad(p) - 1}` : ""}</b>`, lista("namn"), lista("licens"), lista("klubb")]; }));
}

// Alla dokument som kan skrivas ut. "nar" avgör om dokumentet passar just nu.
const DOKUMENT = [
  { id: "deltagare", excel: true, rubrik: "Deltagarlistor", namn: "Deltagarlista, efter klubb", nar: t => t.lag.length, gor: t => utskriftsrubrik(t, "Deltagarlista") + tabell(["Klubb", "Namn", "Lag nr", "Pool/grupp", "Första bana"],
    t.lag.filter(l => !l.utgatt).flatMap(l => l.spelare.map(s => ({ l, s }))).sort((a, b) => (a.s.klubb || "").localeCompare(b.s.klubb || "", "sv") || delaNamn(a.s)[1].localeCompare(delaNamn(b.s)[1], "sv") || a.s.namn.localeCompare(b.s.namn, "sv"))
      .map(({ l, s }) => { const i = startinfo(t, l.id), [f, e] = delaNamn(s); return [esc(s.klubb), esc([e, f].filter(Boolean).join(", ")), l.nr || "", i.plats, i.bana]; })) },
  { id: "perlag", excel: true, namn: "Deltagarlista, per lag", nar: t => t.lag.length, gor: t => utskriftsrubrik(t, "Lag") + tabell(["Lag nr", "Lag", "Klubb", "Pool/grupp", "Första bana"],
    t.lag.filter(l => !l.utgatt).sort((a, b) => (a.nr || 999) - (b.nr || 999)).map(l => { const i = startinfo(t, l.id); return [l.nr || "", esc(lagnamn(l)), esc(klubbar(l).join(", ")), i.plats, i.bana]; })) },
  { id: "ranking", excel: true, namn: "Deltagare med rankingpoäng", nar: t => t.lag.length, gor: t => utskriftsrubrik(t, "Rankingpoäng") + tabell(["Seedat", "Lag", "Poäng per spelare", "Lagets poäng"],
    t.lag.filter(l => !l.utgatt).sort((a, b) => lagranking(b, rankinglista()) - lagranking(a, rankinglista())).map(l => [l.seedad ? Number(l.seedad) : "", esc(lagnamn(l)), l.spelare.map(s => rankinglista()[s.licens] || 0).join(" + "), lagranking(l, rankinglista())])) },
  { id: "avprickning", excel: true, namn: "Avprickningslista", nar: t => t.lag.length, gor: t => utskriftsrubrik(t, "Avprickning" + (t.avgift ? `, startavgift ${kronor(t.avgift)} per lag` : "")) + tabell(["Lag nr", "Lag", "Klubb", "På plats", "Betalt"],
    t.lag.filter(l => !l.utgatt).sort((a, b) => (a.nr || 999) - (b.nr || 999) || lagnamn(a).localeCompare(lagnamn(b), "sv")).map(l => [l.nr || "", esc(lagnamn(l)), esc(klubbar(l).join(", ")), l.paPlats ? "Ja" : "____", l.betalt ? "Ja" : "____"])) },
  { id: "etiketter", namn: "Etiketter för alla lag (24 per ark, 70 × 37 mm)", nar: t => t.lag.length, gor: t => { const tomma = Array(etikettstart - 1).fill('<div class="etikett"></div>');
    const alla = tomma.concat(t.lag.filter(l => !l.utgatt).sort((a, b) => (a.nr || 999) - (b.nr || 999)).map(l => { const i = startinfo(t, l.id); return `<div class="etikett"><b>${l.nr ? "Lag " + l.nr : ""}</b><span>${l.spelare.map(s => esc(s.namn)).join("<br>")}</span><small>${[klubbar(l).map(esc).join(", "), i.plats, i.bana].filter(Boolean).join(" · ")}</small></div>`; }));
    let ut = "<style>@page{margin:0}</style>"; for (let i = 0; i < alla.length; i += 24) ut += `<div class="etikettark">${alla.slice(i, i + 24).join("")}</div>`; return ut; } },
  { id: "matcher", excel: true, rubrik: "Grundspel", namn: "Matcher i omgången", nar: t => t.omgangar.length, gor: t => { const o = t.omgangar[valdOmgang ?? aktuellOmgang(t)] || t.omgangar[aktuellOmgang(t)];
    return utskriftsrubrik(t, `Omgång ${o.nr}`) + tabell(["Bana", "Lag", "Lag", "Resultat"], banordning(o.matcher).map(m => [`<b>${bannamnet(m.bana, true)}</b>`, lagText(m.lag1), m.lag2 ? lagText(m.lag2) : "Vakant", arKlar(m) ? m.p1 + "–" + m.p2 : ""])); } },
  { id: "lappar", namn: "Resultatlappar för omgången", nar: t => t.omgangar.length, gor: t => { const o = t.omgangar[valdOmgang ?? aktuellOmgang(t)] || t.omgangar[aktuellOmgang(t)];
    return banordning(o.matcher.filter(m => m.lag2)).map(m => lapp(t, `Omgång ${o.nr}${m.grupp ? ", grupp " + m.grupp : ""}`, m.bana, m.lag1, m.lag2)).join(""); } },
  { id: "lagkort", namn: "Monradblanketter, ett kort per lag", nar: t => (t.form === "monrad" || t.form === "swiss") && t.omgangar.length, gor: t => t.lag.filter(l => l.nr && !l.utgatt).sort((a, b) => a.nr - b.nr).map(l => `<div class="lapp"><b>${esc(t.namn)}</b> · ${lagText(l.id)} · ${esc(klubbar(l).join(", "))}
    ${tabell(["Omgång", "Bana", "Motståndare", "Resultat", "Vinster", "Klotdiff"], Array.from({ length: t.antalOmgangar }, (_, i) => { const m = t.omgangar[i] && t.omgangar[i].matcher.find(x => x.lag1 === l.id || x.lag2 === l.id);
      const mot = m && (m.lag1 === l.id ? m.lag2 : m.lag1); return [i + 1, m ? bannamnet(m.bana, true) : "", m ? (mot ? lagText(mot) : "Vakant") : "", m && arKlar(m) ? (m.lag1 === l.id ? `${m.p1}–${m.p2}` : `${m.p2}–${m.p1}`) : "", "", ""]; }))}</div>`).join("") },
  { id: "pooler", namn: "Poolblanketter, en per pool", nar: t => t.pooler.length, gor: t => raknaPooler(t).map((p, pi, alla) => { const l = i => p.matcher[i] && { a: p.matcher[i].lag1, b: p.matcher[i].lag2, m: p.matcher[i].m };
    const id = v => v && v !== VAKANT ? lagText(v) : v === VAKANT ? "Vakant" : "", eller = (v, text) => id(v) || `<i>${text}</i>`, fore = alla[(pi + alla.length - 1) % alla.length].pool.nr, cirkel = t.form === "cirkel";
    const till = n => { const x = t.slutspel && t.slutspel.tavlor.find(tv => tv.platser.includes(`P:${p.pool.nr}:${n}`)); return x ? `till ${esc(x.namn)}-slutspel` : ""; };
    return sida(`${utskriftsrubrik(t, FORMER[t.form])}<h2>Pool ${p.pool.nr}</h2>${matchruta("Match 1", l(0).m.bana, id(l(0).a), id(l(0).b))}${matchruta("Match 2", l(1).m.bana, id(l(1).a), id(l(1).b))}
      ${matchruta("Match 3, vinnarna", l(2).m.bana, eller(l(2).a, "Vinnare match 1"), eller(l(2).b, "Vinnare match 2"))}${matchruta("Match 4, förlorarna", l(3).m.bana, eller(l(3).a, "Förlorare match 1"), eller(l(3).b, "Förlorare match 2"))}
      ${l(4) ? matchruta("Skiljematch", l(4).m.bana, eller(l(4).a, "Förlorare match 3"), eller(l(4).b, `Vinnare match 4${cirkel ? ` i pool ${fore}` : ""}`)) : ""}
      ${tabell(["Plac.", "Lag", "Går vidare"], [1, 2, 3, 4].filter(n => p.placeringar[n - 1] !== VAKANT).map(n => [n, id(p.placeringar[n - 1]), till(n)]))}`); }).join("") },
  { id: "grupper", namn: "Gruppblanketter, en per grupp", nar: t => t.grupper.length, gor: t => t.grupper.map(g => sida(`${utskriftsrubrik(t, "Gruppspel")}<h2>Grupp ${g.namn}</h2>${t.omgangar.map(o => { const m = o.matcher.filter(x => x.grupp === g.namn); return m.length ? `<h3>Omgång ${o.nr}</h3>` + tabell(["Bana", "Lag", "Lag", "Resultat"], m.map(x => [bannamnet(x.bana, true), lagText(x.lag1), lagText(x.lag2), arKlar(x) ? `${x.p1}–${x.p2}` : "____ – ____"])) : ""; }).join("")}
    <h3>Tabell</h3>${tabell(["Lag", "Vinster", "Klotdiff", "Plac."], g.lag.map(id => [lagText(id), "", "", ""]))}`)).join("") },
  { id: "stallning", excel: true, namn: "Ställning efter grundspelet", nar: t => arLottad(t) && t.form !== "direkt", gor: t => utskriftsrubrik(t, stallningRubrik(t)) + stallningTabell(t, true) },
  { id: "schema", rubrik: "Slutspel", namn: "Slutspelsscheman", nar: t => t.slutspel, gor: t => liggande + valdaTavlor(t).map(tv => schemaHtml(t, tv)).join("") },
  { id: "splappar", namn: "Resultatlappar för matcher som kan spelas nu", nar: t => t.slutspel || t.pooler.length, gor: t => { const l = spelbaraNu(t); return l.length && l.map(x => lapp(t, x.namn + (x.m.start ? ", kl. " + x.m.start : ""), x.m.bana, x.lag1, x.lag2)).join(""); } },
  { id: "rapport", excel: true, rubrik: "Efter tävlingen", namn: "Tävlingsrapport, placering 1–8", nar: t => arLottad(t), gor: t => (t.slutspel ? t.slutspel.tavlor : [null]).map(tv => sida(`${utskriftsrubrik(t, "Tävlingsrapport")}<p>Typ av tävling: ${FORMER[t.form]}<br>Antal lag: ${t.lag.filter(l => l.nr).length}<br>Tävlingsledare: ${esc(t.ledare) || "______________________"} &nbsp; Huvuddomare: ${esc(t.domare) || "______________________"}</p>${tv ? `<h2>${esc(tv.namn)}-slutspel</h2>` : ""}${placeringstabell(t, tv, 8)}`)).join("") },
  { id: "placeringar", excel: true, namn: "Alla placeringar", nar: t => arLottad(t), gor: t => utskriftsrubrik(t, "Alla placeringar") + (t.slutspel ? t.slutspel.tavlor : [null]).map(tv => `${tv ? `<h2>${esc(tv.namn)}-slutspel</h2>` : ""}${placeringstabell(t, tv, 999)}`).join("") }
];

const valdaTavlor = t => t.slutspel.tavlor.filter(tv => vy !== "slutspel" || !t.slutspel.tavlor.some(x => x.id === visaTavla) || tv.id === visaTavla);

function skrivDokument(id, somPdf) {
  const t = tavling(), d = DOKUMENT.find(x => x.id === id), html = d.gor(t);
  if (!html) { besked("Det finns inga matcher som är klara att spela."); return; }
  $("utskrift").innerHTML = (id === "etiketter" ? "" : "<style>@page{margin:12mm}</style>") + html;
  if (somPdf && window.datorn) window.datorn.visaPdf(`${t.datum} ${t.namn} ${d.namn.split(/[,(]/)[0].trim()}`);
  else window.print();
}

/* ----- Vy: Dokument ----- */
function vyDokument() {
  const t = tavling(), tavlor = t.slutspel ? t.slutspel.tavlor : [];
  let html = `<div class="rubrik"><h2>Skapa dokument</h2></div>`, oppen = false;
  DOKUMENT.forEach(d => {
    if (d.rubrik) { html += `${oppen ? "</div>" : ""}<div class="ruta dokument"><h3>${d.rubrik}</h3>`; oppen = true; }
    html += `<div class="dokrad"><span>${d.namn}</span><span class="knappar">${d.id === "etiketter" ? `<label class="liten">Börja på etikett <input id="etikettstart" class="banval" type="number" min="1" max="24" value="${etikettstart}"></label>` : ""}
      ${window.datorn ? `<button data-gor="pdf" data-dok="${d.id}" ${d.nar(t) ? "" : "disabled"}>Visa som PDF</button>` : ""}<button data-gor="dokument" data-dok="${d.id}" ${d.nar(t) ? "" : "disabled"}>Skriv ut</button>${d.excel ? `<button data-gor="excel" data-dok="${d.id}" ${d.nar(t) ? "" : "disabled"}>Excel</button>` : ""}</span></div>`;
  });
  return html + `</div><div class="ruta"><h3>Resultatfil till SBF Online</h3>
    <p class="dov" style="margin:.3rem 0 .8rem">Filen har samma uppbyggnad som den resultatlista SBF Online har tagit emot tidigare. Kontrollera alltid listan på SBF Online innan Ni skickar in den. Tävlingsledare och domare fyller Ni i där.</p>
    <div class="knappar">${tavlor.length > 1 ? `<label class="liten">Slutspel <select id="sbfTavla">${val(tavlor.map(x => [x.id, x.namn]), tavlor[0].id)}</select></label>` : ""}
      <label class="liten">Till och med plats <select id="sbfTill">${val([["4", "4"], ["5", "5–8"], ["9", "9–16"]], String(sbfTill))}</select></label>
      <button class="huvud" data-gor="sbfFil" ${arLottad(t) ? "" : "disabled"}>Skapa resultatfil</button></div></div>`;
}

/* ----- Vy: Hjälp ----- */
function vyHjalp() {
  return `<div class="rubrik"><h2>Hjälp</h2>${window.datorn || window.webb ? `<button class="huvud" data-gor="manual">Öppna manualen</button>` : ""}</div><div class="ruta hjalp">
    <h3>Så går en tävling till</h3><ol>
      <li><b>Tävling:</b> skapa tävlingen och välj typ av tävling, klass och lagtyp.</li>
      <li><b>Skapa lag:</b> importera deltagarlistan från SBF Online eller skriv in lagen. Importera rankinglistan om Ni vill seeda.</li>
      <li><b>Lotta lag:</b> välj seedning, omgångar, pooler eller grupper och tryck på Lotta.</li>
      <li><b>Grundspelet:</b> fyll i resultaten. Tryck på vinnarens namn så fylls 13 poäng i, eller skriv bana och resultat i Snabbinmatning, till exempel 8 13 7. Tangenten F2 flyttar markören dit.</li>
      <li><b>Slutspelet:</b> följ slutspelen. Vinnarna flyttas vidare automatiskt.</li>
      <li><b>Dokument:</b> skriv ut blanketter och rapporter, och skapa resultatfilen till SBF Online.</li></ol>
    <h3>Rätta ett fel</h3><p>Ändra resultatet direkt i rutan. Påverkas senare matcher frågar programmet först. Knappen <b>Ångra</b> tar tillbaka den senaste ändringen i tävlingen som visas.</p>
    <h3>Typer av tävling</h3><dl>${Object.keys(FORMER).map(f => `<dt>${FORMER[f]}</dt><dd>${FORMTEXT[f]}</dd>`).join("")}</dl>
    <h3>Personuppgifter</h3><p>Allt sparas på den här datorn och inget skickas över internet. Telefonnummer visas bara under Skapa lag och finns med i säkerhetskopiorna.</p>
    ${KONTAKT ? `<h3>Frågor</h3><p>Skriv till ${esc(KONTAKT)}.</p>` : ""}
    <h3>Om programmet</h3>${window.webb ? `<p>Webbversion ${window.webb}, för test. Manualen beskriver Windowsprogrammet, men allt utom installationen och mappen Dokument fungerar på samma sätt här.</p>` : ""}<p>Petanque-app är ett fristående program. Det är inte framtaget av eller i samarbete med ResultIT AB, som gör BouleApp, eller Svenska Bouleförbundet.<br>Lottningen använder edmonds-blossom av Matt Krick (MIT-licens).</p></div>`;
}

/* ---------- Filer ---------- */

// Sparar något som en fil på datorn
function laddaNer(namn, innehall, typ) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([innehall], { type: typ }));
  a.download = namn; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Lägger till spelare i registret. Från en licensfil ersätts allt som fanns tidigare med de nya
// uppgifterna. Spelare som saknas i filen ligger kvar, men räknas inte längre som licensierade.
// Från en rankinglista läggs bara spelare till som inte redan finns.
function sparaRegister(lista, licensfil) {
  const alla = new Map(spelarregister.map(x => [x[0], licensfil ? [x[0], x[1], x[2], x[3], 0] : x]));
  lista.forEach(x => { if (licensfil || !alla.has(x[0])) alla.set(x[0], [x[0], x[1], x[2], x[3], licensfil ? 1 : 0]); });
  spelarregister = [...alla.values()];
  if (licensfil) registerinfo = { fil: licensfil, antal: lista.length, tid: new Date().toISOString() };
  try {
    localStorage.setItem(LAGRING + "-spelare", JSON.stringify(spelarregister));
    localStorage.setItem(LAGRING + "-licensfil", JSON.stringify(registerinfo));
  } catch (fel) { $("sparfel").hidden = false; }
}


// Öppnar datorns filväljare och lämnar tillbaka den valda filen
function valjFil(typ) {
  return new Promise(klar => {
    const f = $("filval"); f.value = ""; f.accept = typ;
    f.onchange = () => klar(f.files[0] || null);
    f.click();
  });
}
const lasFil = async fil => avkodaText(new Uint8Array(await fil.arrayBuffer()));

// Kontrollerar att en fil verkligen är en tävling från det här programmet
function giltigTavling(t) {
  return !!t && typeof t.namn === "string" && Array.isArray(t.lag) && Array.isArray(t.omgangar) && FORMER[t.form]
    && t.lag.every(l => l.id && Array.isArray(l.spelare))
    && (!t.grupper || t.grupper.every(g => Array.isArray(g.lag) && g.lag.every(id => t.lag.some(l => l.id === id))))
    && (!t.pooler || t.pooler.every(p => Array.isArray(p.matcher) && Array.isArray(p.platser) && p.platser.length === 4 && p.platser.every(id => id === null || t.lag.some(l => l.id === id))))
    && (!t.slutspel || (Array.isArray(t.slutspel.underlag) && Array.isArray(t.slutspel.tavlor) && t.slutspel.tavlor.every(tv => Array.isArray(tv.ronder) && Array.isArray(tv.platser)
      && tv.platser.length === 2 ** tv.ronder.length && tv.platser.every(id => id === null || arPekare(id) || t.lag.some(l => l.id === id)))))
    && t.omgangar.every(o => Array.isArray(o.matcher) && o.matcher.every(m =>
      t.lag.some(l => l.id === m.lag1) && (m.lag2 === null || t.lag.some(l => l.id === m.lag2))));
}

const filnamn = t => `${t.datum} ${t.namn}`.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() + ".json";
const filtext = t => JSON.stringify({ program: "Petanque-app", version: 2, tavling: t }, null, 1);

function laggInTavling(t, text) {
  andra(text, () => {
    t = komplettera(JSON.parse(JSON.stringify(t)));
    t.logg = Array.isArray(t.logg) ? t.logg : [];
    const plats = data.tavlingar.findIndex(x => x.id === t.id);
    if (plats >= 0) data.tavlingar[plats] = t; else data.tavlingar.push(t);
    data.aktiv = t.id; valdOmgang = null;
  });
}

/* ---------- Ruta för att lägga till eller ändra ett lag ---------- */

function lagRuta(lag) {
  const d = $("lagruta"), sp = i => (lag && lag.spelare[i]) || { namn: "", licens: "", klubb: "" };
  d.innerHTML = `<form method="dialog"><h2>${lag ? "Ändra lag" : "Lägg till lag"}</h2>
    <p class="dov liten">Fyll i en till tre spelare. Skriv ett namn eller licensnummer så föreslås spelare ur registret. Licensnumret behövs för ranking och resultatfilen till SBF Online.</p>
    ${[0, 1, 2].map(i => `<div class="spelarrad"><input name="n${i}" list="spelarforslag" autocomplete="off" placeholder="Spelare ${i + 1}" aria-label="Namn, spelare ${i + 1}" value="${esc(sp(i).namn)}">
      <input name="l${i}" placeholder="Licens" aria-label="Licens, spelare ${i + 1}" value="${esc(sp(i).licens)}"><input name="k${i}" placeholder="Klubb" aria-label="Klubb, spelare ${i + 1}" value="${esc(sp(i).klubb)}"></div>`).join("")}
    <div class="falt" style="margin-top:1rem"><label>Lagnamn (frivilligt)<input name="namn" value="${esc(lag ? lag.namn : "")}"></label>
    <label>Telefon (frivilligt)<input name="telefon" value="${esc(lag ? lag.telefon : "")}"></label></div>
    <p id="lagfel" class="info fel" role="alert" hidden></p>
    <div class="knappar"><button value="nej" formnovalidate>Avbryt</button><button class="huvud" value="ja">Spara</button></div></form>`;
  d.querySelector("form").insertAdjacentHTML("beforeend", '<datalist id="spelarforslag"></datalist>');
  // Föreslå spelare ur registret medan man skriver namn eller licensnummer
  d.querySelector("form").oninput = e => {
    const typ = e.target.name[0], i = e.target.name[1], f = d.querySelector("form");
    const fyll = x => { f["n" + i].value = `${x[1]} ${x[2]}`; f["l" + i].value = x[0]; f["k" + i].value = x[3]; };
    if (e.target.name === "namn" || !"nl".includes(typ)) return;
    if (typ === "l") { const x = spelarregister.find(y => y[0] === e.target.value.trim()); if (x) fyll(x); return; }
    const vald = e.target.value.match(/ (\d+)\)$/);
    if (vald) { const x = spelarregister.find(y => y[0] === vald[1]); if (x) { fyll(x); return; } }
    const sok = e.target.value.trim().toLowerCase();
    $("spelarforslag").innerHTML = sok.length < 2 ? "" : spelarregister.filter(x => `${x[1]} ${x[2]}`.toLowerCase().includes(sok)).slice(0, 25)
      .map(x => `<option value="${esc(`${x[1]} ${x[2]} (${x[3]} ${x[0]})`)}">`).join("");
  };
  // Spärra spelare som redan är med. Rutan ligger kvar så att det går att rätta.
  const lasFalt = () => { const f = new FormData(d.querySelector("form")), v = n => String(f.get(n)).trim();
    return { namn: v("namn"), telefon: v("telefon"), spelare: [0, 1, 2].map(i => ({ namn: v("n" + i), licens: v("l" + i), klubb: v("k" + i).toUpperCase() })).filter(s => s.namn) }; };
  d.querySelector("form").onsubmit = e => {
    if (e.submitter && e.submitter.value !== "ja") return;
    const sp = lasFalt().spelare, dubbel = sp.find((s, i) => s.licens && sp.findIndex(x => x.licens === s.licens) !== i), annan = sp.find(s => lagMedLicens(s.licens, lag && lag.id));
    const fel = !sp.length ? "Skriv minst ett spelarnamn." : dubbel ? `Licensnummer ${dubbel.licens} står på två spelare.` : annan ? `${annan.namn} är redan med i ${lagetiketten(lagMedLicens(annan.licens, lag && lag.id))}.` : "";
    if (!fel) return;
    e.preventDefault(); $("lagfel").textContent = fel; $("lagfel").hidden = false;
  };
  // Enter ska spara, inte avbryta
  d.querySelector("form").onkeydown = e => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); d.querySelector('[value="ja"]').click(); }
  };
  d.returnValue = "nej";
  d.onclose = () => {
    if (d.returnValue !== "ja") return;
    const nytt = lasFalt(), gamla = lag ? lag.spelare : [];
    // För- och efternamn var för sig behövs i resultatfilen. De hämtas ur laget eller registret.
    nytt.spelare = nytt.spelare.map(s => {
      const g = gamla.find(x => x.namn === s.namn && x.fornamn), x = spelarregister.find(y => y[0] === s.licens && registernamn(y) === s.namn);
      return g ? { ...s, fornamn: g.fornamn, efternamn: g.efternamn } : x ? { ...s, fornamn: x[1], efternamn: x[2] } : s;
    });
    const nyaLic = lag && harBorjat(tavling()) && nytt.spelare.some(s => !gamla.some(x => x.licens === s.licens && x.namn === s.namn));
    andra(`${lag ? "Ändrade" : "La till"} laget ${lagnamn(nytt)}`, () => {
      if (lag) Object.assign(hittaLag(lag.id), nytt); else laggTillLag(nytt);
    });
    if (nyaLic) besked("Laget är ändrat. Tävlingen har börjat, så kontrollera ändringen med domaren.");
  };
  d.showModal();
}

function laggTillLag(l) {
  tavling().lag.push({ id: nyttId(), namn: "", telefon: "", seedad: false, utgatt: false, lott: Math.random(), ...l });
}

/* ---------- Vad varje knapp gör ---------- */

// En tom tävling med dagens datum
function nyTavlingsdata() {
  const idag = new Date(); idag.setMinutes(idag.getMinutes() - idag.getTimezoneOffset());
  return komplettera({ id: nyttId(), namn: "Ny tävling", datum: idag.toISOString().slice(0, 10), klass: "Öppen", lagtyp: "Dubbel",
    form: "monrad", antalOmgangar: 5, forstaBana: 1, vakantRegel: "ingen", undvikKlubb: true, ommoteSista: false,
    lag: [], omgangar: [], logg: [] });
}

const HANDLINGAR = {
  ...DAGENS_HANDLINGAR,
  nyTavling() {
    andra("Skapade tävlingen", () => {
      const t = nyTavlingsdata();
      data.tavlingar.push(t); data.aktiv = t.id; valdOmgang = null;
    });
    const f = document.querySelector('[data-falt="namn"]'); f.focus(); f.select();
  },
  oppna(k) { data.aktiv = k.dataset.id; valdOmgang = null; bytLage = false; spara(); rita(); },
  async taBortTavling(k) {
    const t = data.tavlingar.find(x => x.id === k.dataset.id);
    if (!await fraga("Ta bort tävlingen?", `${t.namn} tas bort med alla lag och resultat. Det går att ångra tills programmet stängs.`, "Ta bort")) return;
    andra(`Tog bort tävlingen ${t.namn}`, () => {
      data.tavlingar = data.tavlingar.filter(x => x.id !== t.id);
      if (data.aktiv === t.id) data.aktiv = null;
    });
  },
  manual() { if (window.datorn) window.datorn.oppnaManual(); else window.open("manual.pdf", "_blank"); },
  gaTill(k) { vy = k.dataset.vart; rita(); window.scrollTo(0, 0); },
  nyttLag() {
    const t = tavling();
    if (t.form === "grupp" && t.grupper.length) { besked("Grupperna är redan lottade. Ta bort lottningen först om fler lag ska vara med."); return; }
    if (harPekare(t) && arLottad(t)) besked("Tävlingen är lottad. Lägg sedan in laget på en vakant plats under Grundspelet.");
    else if (arLottad(t)) besked("Tävlingen har börjat. Laget kommer med från nästa omgång, eller på en vakant plats.");
    lagRuta(null);
  },
  bytSpelare(k) { bytRuta(k && k.dataset.id); },
  redigeraLag(k) { lagRuta(hittaLag(k.dataset.id)); },
  taBortLag(k) {
    const l = hittaLag(k.dataset.id);
    andra(`Tog bort laget ${lagnamn(l)}`, () => { tavling().lag = tavling().lag.filter(x => x.id !== l.id); });
    besked("Laget är borttaget. Tryck på Ångra om det blev fel.");
  },
  // Från menyn: samma sak som knappen Beräkna nästa omgång
  nastaOmgang() {
    vy = "omgangar"; valdOmgang = null; rita();
    const n = $("nasta");
    if (n && !n.disabled && n.dataset.gor === "lotta") n.click(); else besked("Nästa omgång kan beräknas när alla resultat är ifyllda.");
  },
  async utga(k) {
    const l = hittaLag(k.dataset.id), t = tavling();
    const upptagen = l.utgatt && l.spelare.find(s => lagMedLicens(s.licens, l.id));
    if (upptagen) { besked(`${upptagen.namn} spelar nu i ${lagetiketten(lagMedLicens(upptagen.licens, l.id))}. Byt spelare där innan laget återinförs.`); return; }
    const spelat = allaLagrade(t).length && (harPekare(t) ? allaSpelmatcher(t).some(x => harPoang(x.m) && (x.lag1 === l.id || x.lag2 === l.id)) : true);
    if (!l.utgatt && harPekare(t) && !spelat) {
      // Laget har inte spelat: gör platsen vakant, så får motståndaren gå vidare
      if (!await fraga("Ta bort laget?", `${lagnamn(l)} tas bort ur lottningen och platsen blir vakant. Motståndaren går vidare utan match.`, "Ta bort laget")) return;
      andra(`${lagnamn(l)} togs bort ur lottningen`, () => {
        t.pooler.forEach(p => { p.platser = p.platser.map(x => x === l.id ? null : x); });
        t.omgangar.forEach(o => o.matcher.forEach(m => {
          if (m.lag1 === l.id && m.lag2) [m.lag1, m.lag2] = [m.lag2, null]; else if (m.lag2 === l.id) m.lag2 = null; else return;
          m.p1 = 13; m.p2 = 7;
        }));
        l.utgatt = true;
      });
      return;
    }
    if (l.utgatt) {
      const gor = x => { const y = x.lag.find(z => z.id === l.id); y.utgatt = false; delete y.struket; };
      const berorda = harPekare(t) || t.slutspel ? berordaMatcher(t, gor) : [];
      const svar = berorda.length ? await fragaBerorda("Laget återinförs", "Walkovern tas bort och matcherna ska spelas.", berorda) : "behall";
      if (svar === "nej") return;
      andra(`${lagnamn(l)} är med igen`, () => {
        gor(t);
        if (svar === "tom") { const idn = new Set(berorda.map(x => x.m.id)); allaLagrade(t).filter(x => idn.has(x.id)).forEach(tomMatch); }
      });
      return;
    }
    // Resultaten kan strykas så länge slutspelet inte är lottat
    const egna = t.omgangar.flatMap(o => o.matcher).filter(m => m.lag2 && (m.lag1 === l.id || m.lag2 === l.id));
    const spelade = egna.filter(m => arKlar(m) && !m.wo).length, kanStryka = !harPekare(t) && !t.slutspel;
    let svar;
    if (kanStryka && spelade) {
      // Föreslå samma val som för ett lag som utgått tidigare, annars efter tävlingsform
      const forra = t.lag.find(x => x.utgatt && x.avhoppsval), stryk = forra ? forra.avhoppsval === "stryk" : t.form !== "monrad";
      const val = [["rakna", "Räkna kvar resultaten", !stryk], ["stryk", "Stryk resultaten", stryk]];
      svar = await valruta("Ska laget utgå?", `${lagnamn(l)} lottas inte in igen och en ospelad match blir walkover, 13–7.\n\nLaget har spelat ${spelade} match${spelade > 1 ? "er" : ""}. Stryks resultaten räknas matcherna inte för någon, inte heller för dem som vann. Räknas de kvar behåller motståndarna sina poäng.\n\nFråga domaren om Ni är osäkra.`,
        [["nej", "Avbryt"], ...(stryk ? val : val.reverse())]);
    } else svar = await fraga("Ska laget utgå?", `${lagnamn(l)} lottas inte in igen. Ospelade matcher blir walkover, 13–7 till motståndaren.`, "Laget utgår") ? "ok" : "nej";
    if (svar === "nej") return;
    andra(`${lagnamn(l)} utgår${svar === "stryk" ? ", resultaten stryks" : svar === "rakna" ? ", resultaten räknas kvar" : ""}`, () => {
      const x = hittaLag(l.id);
      x.utgatt = true;
      if (svar !== "ok") x.avhoppsval = svar;
      // I gruppspel räknas inte heller walkover om laget aldrig har spelat
      if (svar === "stryk" || (kanStryka && t.form === "grupp" && !spelade)) x.struket = true;
    });
  },
  async fyllVakans(k) {
    const t = tavling(), lista = oplacerade(t), id = await valruta("Lägg till lag", "Vilket lag ska få den vakanta platsen?", [["nej", "Avbryt"], ...lista.map(l => [l.id, lagnamn(l)])]);
    if (!lista.some(l => l.id === id)) return;
    const gor = x => {
      if (k.dataset.pool) x.pooler[k.dataset.pool - 1].platser[k.dataset.plats] = id;
      else { const m = x.omgangar.at(-1).matcher.find(y => y.id === k.dataset.match); m.lag2 = id; m.p1 = m.p2 = null; if (!m.bana && !x.antalBanor) m.bana = Math.max(0, ...x.omgangar.at(-1).matcher.map(y => parseInt(y.bana, 10) || 0)) + 1; }
    };
    const berorda = harPekare(t) ? berordaMatcher(t, gor) : [];
    const svar = berorda.length ? await fragaBerorda("Laget får en match", `${lagnamn(hittaLag(id))} läggs in på den vakanta platsen.`, berorda) : "behall";
    if (svar === "nej") return;
    andra(`${lagnamn(hittaLag(id))} fick en vakant plats`, () => {
      gor(t); numrera(t);
      if (svar === "tom") { const idn = new Set(berorda.map(x => x.m.id)); allaLagrade(t).filter(x => idn.has(x.id)).forEach(tomMatch); }
    });
  },
  seeda(k) {
    const l = hittaLag(k.dataset.id);
    andra(`${l.seedad ? "Tog bort seedning för" : "Seedade"} ${lagnamn(l)}`, () => {
      const t = tavling(), hogst = Math.max(0, ...t.lag.map(x => Number(x.seedad) || 0));
      if (!l.seedad) { l.seedad = hogst + 1; return; }
      const nr = l.seedad; l.seedad = 0;                     // övriga flyttas upp ett steg
      t.lag.forEach(x => { if (x.seedad > nr) x.seedad--; });
    });
  },
  foreslaSeed(k) {
    const n = Number(k.dataset.n), t = tavling();
    const bast = t.lag.slice().sort((a, b) => lagranking(b, rankinglista()) - lagranking(a, rankinglista()))
      .filter(l => lagranking(l, rankinglista()) > 0).slice(0, n);
    if (n && bast.length < n) { besked(`Bara ${bast.length} lag har rankingpoäng. Hämta en rankinglista eller seeda för hand med stjärnorna.`); return; }
    andra(n ? `Seedade de ${n} högst rankade lagen` : "Tog bort all seedning", () => t.lag.forEach(l => { l.seedad = bast.indexOf(l) + 1; }));
  },
  async importLag() {
    const fil = await valjFil(".csv,.txt,text/csv,text/plain"); if (!fil) return;
    const { lag, fel } = lasAnmalningar(await lasFil(fil));
    if (!lag.length) { await fraga("Inga lag hittades", "Filen verkar inte vara en anmälningslista från SBF Online.", "Stäng", ""); return; }
    // Hoppa över lag där någon spelare redan är med (samma licensnummer)
    const finns = new Set(tavling().lag.flatMap(l => l.spelare.map(s => s.licens)).filter(Boolean));
    const nya = [], dubbla = [];
    lag.forEach(l => {
      if (l.spelare.some(s => s.licens && finns.has(s.licens))) { dubbla.push(l); return; }
      l.spelare.forEach(s => s.licens && finns.add(s.licens)); nya.push(l);
    });
    if (nya.length) andra(`Importerade ${nya.length} lag från ${fil.name}`, () => nya.forEach(laggTillLag));
    let text = `${nya.length} lag lades till.`;
    if (dubbla.length) text += `\n\nHoppade över ${dubbla.length} lag, eftersom en spelare redan är anmäld:\n${dubbla.map(lagnamn).join("\n")}`;
    if (fel.length) text += `\n\nKunde inte läsa rad ${fel.join(", ")}. Lägg till de lagen för hand.`;
    await fraga("Anmälningar hämtade", text, "Klart", "");
  },
  async importRanking() {
    const fil = await valjFil(".csv,.txt,text/csv,text/plain"); if (!fil) return;
    const text = await lasFil(fil), r = lasRanking(text);
    if (!r.antal) { await fraga("Ingen ranking hittades", "Filen verkar inte vara en rankinglista från SBF Online.", "Stäng", ""); return; }
    const gissning = gissaRankingklass(fil.name);
    const klass = await valruta("Vilken klass gäller rankinglistan?", `${fil.name}, ${r.antal} spelare. En tidigare lista för samma klass ersätts.`,
      [["nej", "Avbryt"], ...RANKINGKLASSER.map(k => [k, k, k === gissning])]);
    if (!RANKINGKLASSER.includes(klass)) return;
    andra(`Importerade rankinglistan ${fil.name} för ${klass}`, () => { data.rankingar[klass] = { ranking: r.ranking, info: `${fil.name}, ${r.antal} spelare` }; });
    sparaRegister(lasSpelarregister(text));
    besked(`${r.antal} spelare hämtades.${r.fel.length ? ` Rad ${r.fel.slice(0, 10).join(", ")} kunde inte läsas.` : ""}`);
  },
  async lottaAllt() {
    const t = tavling(), saknas = t.avprickning ? t.lag.filter(l => !l.utgatt && !l.paPlats) : [];
    let utan = false;
    if (saknas.length) {
      const svar = await valruta(saknas.length === 1 ? "Ett lag är inte avprickat" : `${saknas.length} lag är inte avprickade`, `${saknas.slice(0, 12).map(lagnamn).join("\n")}${saknas.length > 12 ? `\noch ${saknas.length - 12} till` : ""}\n\nLottar Ni utan dem markeras de som utgångna. De kan återinföras under Skapa lag.`,
        [["nej", "Avbryt"], ["utan", "Lotta utan dem"], ["alla", "Lotta alla lag", true]]);
      if (svar === "nej") return;
      utan = svar === "utan";
      const prov = { ...t, lag: t.lag.filter(l => !saknas.includes(l)) }, kvar = prov.lag.filter(l => !l.utgatt).length;
      if (utan && (kvar < minstaLag(t) || slutspelsfel(prov))) { besked(kvar < minstaLag(t) ? `Det behövs minst ${minstaLag(t)} lag.` : slutspelsfel(prov)); return; }
    }
    andra(utan ? `Lottade tävlingen utan ${saknas.length} lag` : "Lottade tävlingen", () => {
      if (utan) saknas.forEach(l => { l.utgatt = true; });
      if (t.form === "grupp") {
        t.antalGrupper = Math.min(t.antalGrupper, Math.floor(t.lag.filter(l => !l.utgatt).length / 2));
        t.grupper = lottaGrupper(t, t.antalGrupper);
        t.omgangar = gruppschema(t, t.grupper);
      } else if (arPool(t)) {
        const val = spInstallning(t);
        t.pooler = lottaPooler(t, poolantal(t).antal);
        t.spVal = val;
        t.slutspel = skapaSlutspel(t);
      } else {
        const { omgang, ommoten } = lottaOmgang(t);
        t.omgangar.push({ ...omgang, ommoten });
        if (t.form === "direkt") t.slutspel = skapaSlutspel(t);
      }
      numrera(t);
      valdOmgang = 0; vy = "omgangar"; visaTavla = "alla";
    });
    sakerhetskopia("Tävlingen är lottad");
    window.scrollTo(0, 0);
  },
  async borjaOm() {
    const t = tavling(), n = allaLagrade(t).filter(m => harPoang(m)).length;
    if (!await fraga("Ta bort lottningen?", `Grundspelet${t.slutspel ? " och slutspelet" : ""} tas bort${n ? `, och ${n} resultat försvinner` : ""}. Lagen finns kvar och Ni kan lotta om.`, "Ta bort")) return;
    andra("Tog bort lottningen", () => {
      t.pooler = []; t.grupper = []; t.omgangar = []; t.slutspel = null; valdOmgang = null; vy = "lotta";
      t.lag.forEach(l => { delete l.nr; });
    });
  },
  async omOmgang() {
    const t = tavling(), o = t.omgangar.at(-1), spelade = o.matcher.filter(m => m.lag2 && harPoang(m)).length;
    if (t.slutspel) { besked("Slutspelet är redan lottat. Ta bort det först."); return; }
    if (!await fraga("Beräkna om omgången?", `Omgång ${o.nr} lottas om efter de resultat och lag som gäller nu.${spelade ? ` ${spelade} ifyllda resultat försvinner.` : ""}`, "Beräkna om")) return;
    andra(`Beräknade om omgång ${o.nr}`, () => {
      t.omgangar.pop();
      const { omgang, ommoten } = lottaOmgang(t);
      t.omgangar.push({ ...omgang, ommoten }); numrera(t); valdOmgang = t.omgangar.length - 1;
    });
  },
  spForslag() { const t = tavling(); andra("Återställde förslaget till slutspel", () => { t.spEgen = false; }); },
  bytlag(k) {
    if (!bytForsta) { bytForsta = k.dataset.id; bytLage = true; rita(); return; }
    bytTvaLag(bytForsta, k.dataset.id);
  },
  tillSlutspel() { vy = "slutspel"; rita(); window.scrollTo(0, 0); },
  lottaSlutspel() {
    const t = tavling();
    sakerhetskopia("Före slutspelet");
    andra("Lottade slutspelet", () => { if (arPool(t)) t.spVal = spInstallning(t); t.slutspel = skapaSlutspel(t); visaTavla = "alla"; });
  },
  async taBortSlutspel() {
    const t = tavling(), n = t.slutspel.tavlor.flatMap(allaMatcher).filter(harPoang).length;
    if (!await fraga("Skapa om slutspelet?", `Lottningen tas bort${n ? ` och ${n} ifyllda resultat försvinner` : ""}. Grundspelet påverkas inte. Därefter kan Ni ändra inställningarna och lotta slutspelet på nytt.`, "Ta bort lottningen")) return;
    andra("Tog bort slutspelet", () => { t.slutspel = null; });
  },
  async uppdateraSlutspel() {
    const t = tavling(), andringar = andratUnderlag(t);
    const prov = JSON.parse(JSON.stringify(t)), spelade = bytUnderlag(prov, andringar).length;
    let svar = "behall";
    if (spelade) svar = await valruta("Berörda matcher är redan spelade", `${spelade} match${spelade > 1 ? "er" : ""} i slutspelet påverkas av att lagen byter plats.

Töm resultaten om matcherna ska spelas om. Behåll dem om resultaten ska gälla för de nya lagen.`,
      [["nej", "Avbryt"], ["behall", "Behåll resultaten"], ["tom", "Töm resultaten", true]]);
    if (svar === "nej") return;
    andra(`Uppdaterade slutspelet efter ändrade placeringar${svar === "tom" ? `. ${spelade} resultat tömdes` : ""}`, () => {
      const matcher = bytUnderlag(t, andringar);
      if (svar === "tom") matcher.forEach(tomMatch);
    });
    besked("Slutspelet är uppdaterat.");
  },
  trycklag(k) {
    const l = hittaTradmatch(k.dataset.spm);
    if (!matchSpelbar(l) || arKlar(l.m)) return;
    const falt = k.dataset.falt2, annan = falt === "p1" ? "p2" : "p1";
    sattTradpoang(l.m.id, falt, 13);
    const ruta = document.querySelector(`[data-spm="${l.m.id}"][data-tpoang="${annan}"]`); ruta.focus(); ruta.select();
  },
  skrivSlutspel() { skrivDokument("schema"); },
  skrivSpLappar() { skrivDokument("splappar"); },
  skrivPooler() { skrivDokument("pooler"); },
  dokument(k) { skrivDokument(k.dataset.dok); },
  pdf(k) { skrivDokument(k.dataset.dok, true); },
  excel(k) {
    const t = tavling(), d = DOKUMENT.find(x => x.id === k.dataset.dok), namn = d.namn.split(/[,(]/)[0].trim();
    laddaNer(`${t.datum} ${t.namn} ${d.namn}`.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() + ".xlsx", skapaXlsx(namn, htmlTillRader(d.gor(t))),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    besked("Excelfilen är skapad.");
  },
  sbfFil() {
    const t = tavling(), tv = t.slutspel ? t.slutspel.tavlor.find(x => x.id === ($("sbfTavla") || {}).value) || t.slutspel.tavlor[0] : null;
    if (!placeringslista(t, tv).length) { besked("Finalen måste vara spelad innan resultatfilen kan skapas."); return; }
    const saknar = t.lag.some(l => l.spelare.some(s => !s.licens));
    laddaNer(`SBFOnline-${t.namn}.txt`.replace(/[^\p{L}\p{N} _.-]/gu, ""), tillWindows1252(sbfText(t, tv, sbfTill)), "text/plain");
    besked(saknar ? "Filen är skapad. Obs! Minst en spelare i tävlingen saknar licensnummer." : "Filen är skapad.");
  },
  lotta() {
    const t = tavling();
    if (t.omgangar.length && !omgangKlar(t.omgangar[t.omgangar.length - 1])) return;
    if (t.slutspel) { besked("Slutspelet är redan lottat. Ta bort det först."); return; }
    if (t.lag.filter(l => !l.utgatt).length < 2) { besked("Det behövs minst två lag för att lotta."); return; }
    if (t.omgangar.length) sakerhetskopia(`Efter omgång ${t.omgangar.length}`);
    const { omgang, ommoten } = lottaOmgang(t);
    omgang.ommoten = ommoten;
    valdOmgang = t.omgangar.length;
    andra(`Beräknade omgång ${omgang.nr}`, () => { t.omgangar.push(omgang); numrera(t); });
  },
  visaOmgang(k) { valdOmgang = Number(k.dataset.n); rita(); },
  tillStallning() { vy = "stallning"; rita(); },
  async taBortOmgang() {
    const t = tavling(), o = t.omgangar[t.omgangar.length - 1];
    if (t.slutspel) { besked("Slutspelet är redan lottat. Ta bort det först."); return; }
    if (t.form === "grupp") {
      const n = t.omgangar.flatMap(x => x.matcher).filter(harPoang).length;
      if (!await fraga("Ta bort gruppspelet?", `Alla grupper och matcher tas bort${n ? ` och ${n} ifyllda resultat försvinner` : ""}. Ni kan sedan lotta om.`, "Ta bort")) return;
      andra("Tog bort gruppspelet", () => { t.grupper = []; t.omgangar = []; valdOmgang = null; });
      return;
    }
    const spelade = o.matcher.filter(m => m.lag2 && (m.p1 !== null || m.p2 !== null)).length;
    if (!await fraga("Ta bort lottningen?", `Omgång ${o.nr} tas bort${spelade ? ` och ${spelade} ifyllda resultat försvinner` : ""}. Ni kan sedan lotta om den.`, "Ta bort")) return;
    andra(`Tog bort lottningen av omgång ${o.nr}`, () => { t.omgangar.pop(); valdOmgang = null; });
  },
  byt() { bytLage = !bytLage; bytForsta = null; rita(); },
  lagtryck(k) {
    const t = tavling(), o = t.omgangar[valdOmgang], id = k.dataset.id;
    const m = o.matcher.find(x => x.id === k.dataset.match);
    if (!bytLage) {
      // Fyll i 13 för laget och hoppa till det andra lagets ruta
      if (!m.lag2 || arKlar(m)) return;
      const falt = m.lag1 === id ? "p1" : "p2", annan = falt === "p1" ? "p2" : "p1";
      if (t.form === "direkt") sattTradpoang(m.id, falt, 13); else sattPoang(o, m, falt, 13);
      const ruta = document.querySelector(`[data-match="${m.id}"][data-poang="${annan}"]`); if (ruta) { ruta.focus(); ruta.select(); }
      return;
    }
    if (!bytForsta || bytForsta === id) { bytForsta = bytForsta === id ? null : id; rita(); return; }
    if (t.form === "grupp" || t.form === "direkt") { bytTvaLag(bytForsta, id); return; }
    const a = bytForsta, tidigare = { ...t, omgangar: t.omgangar.slice(0, -1) };
    andra(`Bytte plats på ${lagnamn(hittaLag(a))} och ${lagnamn(hittaLag(id))}`, () => {
      o.matcher.forEach(x => ["lag1", "lag2"].forEach(f => { if (x[f] === a) x[f] = id; else if (x[f] === id) x[f] = a; }));
      o.ommoten = 0; bytForsta = null; bytLage = false;
    });
    const moten = tidigareMoten(tidigare);
    const igen = o.matcher.filter(x => x.lag2 && moten[x.lag1 + "|" + x.lag2]).length;
    besked(igen ? `Lagen har bytt plats. Obs! ${igen} match har spelats tidigare.` : "Lagen har bytt plats.");
  },
  skrivMatcher() { skrivDokument("matcher"); },
  skrivLappar() { skrivDokument("lappar"); },
  skrivStallning() { skrivDokument("stallning"); },
  async importRegister() {
    const fil = await valjFil(".csv,.txt,text/csv,text/plain"); if (!fil) return;
    const text = await lasFil(fil), lista = lasSpelarregister(text);
    // I licensfilen står licensnumret först på varje rad
    if (!lista.length || !delaUppRader(text).slice(0, 20).every(k => /^\d+$/.test(k[0]))) { await fraga("Inga spelare hittades", "Filen verkar inte vara ett licensregister från SBF Online.", "Stäng", ""); return; }
    sparaRegister(lista, fil.name);
    rita();
    const saknas = tavling() ? tavling().lag.filter(l => !l.utgatt).flatMap(l => l.spelare).filter(s => s.licens && !spelarregister.some(x => x[0] === s.licens && x[4])) : [];
    if (saknas.length) await fraga("Licensregistret är importerat", `${lista.length} licenser lästes in.\n\nDe här anmälda spelarna saknas i registret:\n${saknas.slice(0, 15).map(s => `${s.namn} (${s.licens})`).join("\n")}${saknas.length > 15 ? `\noch ${saknas.length - 15} till` : ""}\n\nKontrollera deras licenser på SBF Online.`, "Klart", "");
    else besked(`${lista.length} licenser är importerade.${tavling() && tavling().lag.length ? " Alla anmälda spelare med licensnummer finns i registret." : ""}`);
  },
  sparaFil() {
    const t = tavling();
    laddaNer(filnamn(t), filtext(t), "application/json");
  },
  async aterstallFil() {
    const fil = await valjFil(".json,application/json"); if (!fil) return;
    let t; try { t = JSON.parse(await lasFil(fil)).tavling; } catch (fel) { /* hanteras nedan */ }
    if (!giltigTavling(t)) { await fraga("Filen gick inte att öppna", "Välj en säkerhetskopia som har sparats från Petanque-app.", "Stäng", ""); return; }
    if (data.tavlingar.some(x => x.id === t.id) && !await fraga("Ersätta tävlingen?", `${t.namn} finns redan. Vill Ni ersätta den med kopian från filen?`, "Ersätt")) return;
    laggInTavling(t, `Öppnade säkerhetskopian ${fil.name}`); besked("Säkerhetskopian är öppnad.");
  },
  async aterstallKopia(k) {
    const kopia = JSON.parse(localStorage.getItem(KOPIOR) || "[]")[Number(k.dataset.n)];
    if (!kopia || !await fraga("Återställa kopian?", `${kopia.tavling.namn} går tillbaka till läget "${kopia.text}". Det går att ångra.`, "Återställ")) return;
    laggInTavling(kopia.tavling, `Återställde kopian: ${kopia.text}`); besked("Kopian är återställd.");
  }
};

/* ---------- Resultat ---------- */

function sattPoang(omgang, m, falt, varde) {
  if (m[falt] === varde) { uppdateraRad(omgang, m); return; }
  sparaResultat(m, r => `Omgång ${omgang.nr}: ${lagnamn(hittaLag(m.lag1))} – ${lagnamn(hittaLag(m.lag2))}, ${r}`, () => { m[falt] = varde; });
  uppdateraRad(omgang, m);
  if (andratUnderlag(tavling()).length) besked("Placeringarna ändrades och slutspelet påverkas. Öppna Slutspel för att uppdatera det.");
}

async function poangAndrad(ruta) {
  const t = tavling(), o = t.omgangar[valdOmgang], m = o.matcher.find(x => x.id === ruta.dataset.match), falt = ruta.dataset.poang;
  const text = ruta.value.trim();
  if (text !== "" && (!/^\d{1,2}$/.test(text) || Number(text) > 13)) {
    ruta.value = m[falt] ?? ""; besked("Poängen ska vara mellan 0 och 13."); return;
  }
  const nytt = text === "" ? null : Number(text);
  if (nytt === m[falt]) return;
  if (t.form === "direkt") { sattTradpoang(m.id, falt, nytt); return; }
  if (t.form !== "grupp" && valdOmgang < t.omgangar.length - 1 && ruta.dataset.godkand !== "1") {
    const ok = await fraga("Rätta ett äldre resultat?", `Omgång ${o.nr + 1} är redan lottad. Ställningen räknas om direkt, men redan lottade matcher ändras inte.\n\nVill Ni ha en ny lottning tar Ni bort den senaste omgången efteråt.`, "Rätta resultatet");
    if (!ok) { ruta.value = m[falt] ?? ""; return; }
    // Fråga inte en gång till för samma match
    document.querySelectorAll(`[data-poang][data-match="${m.id}"]`).forEach(r => { r.dataset.godkand = "1"; });
  }
  sattPoang(o, m, falt, nytt);
}

/* ---------- Koppla ihop klick och tangenter med funktionerna ---------- */

document.addEventListener("click", e => {
  const k = e.target.closest("[data-gor]");
  if (k && !k.disabled) HANDLINGAR[k.dataset.gor](k);
  const n = e.target.closest("nav [data-vy]");
  if (n && !n.disabled) { vy = n.dataset.vy; bytLage = false; bytForsta = null; rita(); window.scrollTo(0, 0); }
});

document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.poang) { poangAndrad(el); return; }
  if (el.dataset.tpoang) {
    const text = el.value.trim();
    if (text !== "" && (!/^\d{1,2}$/.test(text) || Number(text) > 13)) { uppdateraTavlor(); besked("Poängen ska vara mellan 0 och 13."); return; }
    sattTradpoang(el.dataset.spm, el.dataset.tpoang, text === "" ? null : Number(text)); return;
  }
  if (el.dataset.bana) { banaAndrad(el); return; }
  if (el.dataset.start) { startAndrad(el); return; }
  if (el.dataset.sp) { slutspelsval(el); return; }
  if (el.id === "valjOmgang") { valdOmgang = Number(el.value); bytLage = false; bytForsta = null; rita(); return; }
  if (el.id === "valjSlutspel") { visaTavla = el.value; rita(); return; }
  if (el.id === "etikettstart") { etikettstart = Math.min(24, Math.max(1, Math.round(Number(el.value)) || 1)); el.value = etikettstart; return; }
  if (el.id === "sbfTill") { sbfTill = Number(el.value); return; }
  if (el.id === "bannamn") { andra("Ändrade banornas namn", () => { data.bannamn = el.value.split("\n").map(x => x.trim()); }, false); return; }
  if (el.dataset.brons) {
    andra("Ändrade inställningarna för slutspel", () => {
      const t = tavling(), i = Number(el.dataset.brons);
      while (t.spVal.length <= i) t.spVal.push({ namn: gruppnamn(t.spVal.length), antal: 4, brons: false });
      t.spVal[i].brons = el.checked;
    }, false); return;
  }
  const falt = el.dataset.falt;
  if (!falt) return;
  const t = tavling();
  let v = el.type === "checkbox" ? el.checked : el.value.trim();
  if (el.type === "number") {
    v = Math.round(Number(v));
    if (!(v >= Number(el.min) && v <= Number(el.max))) { besked(`Välj ett tal mellan ${el.min} och ${el.max}.`); el.value = t[falt]; return; }
  }
  if (falt === "forlorareUt" || falt === "friSeed") v = v === "ja";
  if (falt === "banorPerPool" || falt === "perBana") v = Number(v);
  if (falt === "namn" && !v) { el.value = t.namn; return; }
  andra("Ändrade tävlingens inställningar", () => { t[falt] = v; if (falt === "klass") t.rankingval = ""; if (falt === "antalBanor" && arLottad(t)) nyttAntalBanor(t); }, ["form", "antalBanor", "antalGrupper", "antalPooler", "forlorareUt", "bannamn", "rankingval", "friSeed"].includes(falt));
});

// Matcherna som hör ihop med en match: samma omgång, eller samma omgång i slutspelet
function sammaOmgang(id) {
  const t = tavling(), o = t.omgangar.find(x => x.matcher.some(m => m.id === id));
  if (o) return banordning(o.matcher.filter(m => m.lag2));
  for (const tv of t.slutspel ? t.slutspel.tavlor : []) {
    const x = raknaTavla(tv, t), rond = x.ronder.find(q => q.some(l => l.m.id === id));
    if (rond) return rond.filter(l => !l.frilott).map(l => l.m);
  }
  return [];
}

// Ändrad bana. Är det första matchen i omgången kan de andra följa efter.
async function banaAndrad(el) {
  const id = el.dataset.spm, m = allaLagrade(tavling()).find(x => x.id === id), text = el.value.trim().toUpperCase();
  if (text !== "" && !/^[1-9]\d{0,2}[A-D]?$/.test(text)) { el.value = m.bana ?? ""; besked("Skriv ett bannummer, till exempel 4 eller 4A."); return; }
  const bana = text === "" ? null : /^\d+$/.test(text) ? Number(text) : text;
  if (bana === m.bana) { el.value = m.bana ?? ""; return; }
  const rad = sammaOmgang(id);
  let folj = false, lista = [];
  if (bana !== null && rad.length > 1 && rad[0].id === id) {
    const tva = /[A-D]$/.test(text);
    lista = tva ? banlista(parseInt(text, 10), rad.length + 1, 2).slice(text.endsWith("B") ? 1 : 0) : banlista(bana, rad.length, 1);
    folj = await valruta("Ska övriga banor följa efter?", `Första matchen får bana ${text}. De andra ${rad.length - 1} matcherna i omgången kan få banorna ${lista[1]} till ${lista[rad.length - 1]}.`,
      [["nej", "Ändra bara den här"], ["ja", "Ändra alla", true]]) === "ja";
  }
  andra(folj ? `Numrerade banorna från ${text}` : `Bytte bana till ${text || "ingen"}`, () => {
    if (folj) rad.forEach((x, i) => { x.bana = lista[i]; }); else m.bana = bana;
  }, false);
  visaBanor();
}

// Ändrad starttid. Första matchens tid kan gälla för hela omgången.
async function startAndrad(el) {
  const id = el.dataset.spm, m = allaLagrade(tavling()).find(x => x.id === id), rad = sammaOmgang(id);
  // Tiden kan skrivas som 13:30, 13.30 eller 1330
  const delar = el.value.trim().match(/^(\d{1,2})[:.]?(\d{2})$/), tid = delar ? delar[1].padStart(2, "0") + ":" + delar[2] : null;
  if (el.value.trim() !== "" && (!delar || delar[1] > 23 || delar[2] > 59)) { el.value = m.start || ""; besked("Skriv tiden som 13:30."); return; }
  if (tid === (m.start || null)) { el.value = m.start || ""; return; }
  let alla = false;
  if (tid && rad.length > 1 && rad[0].id === id) alla = await valruta("Samma starttid för hela omgången?", `Omgången har ${rad.length} matcher.`,
    [["nej", "Bara den här matchen"], ["ja", `Alla kl. ${tid}`, true]]) === "ja";
  andra(tid ? `Starttid ${tid} för ${alla ? "hela omgången" : "en match"}` : "Tog bort en starttid", () => { (alla ? rad : [m]).forEach(x => { x.start = tid; }); }, false);
  visaBanor();
}

// Visar sparade banor och tider i rutorna utan att rita om sidan
function visaBanor() {
  const alla = new Map(allaLagrade(tavling()).map(m => [m.id, m]));
  document.querySelectorAll("[data-bana],[data-start]").forEach(e => { const m = alla.get(e.dataset.spm); if (m) e.value = (e.dataset.bana ? m.bana : m.start) ?? ""; });
}

// Inställningarna för slutspel: antal, namn, lag och bronsmatch
function slutspelsval(el) {
  const t = tavling(), falt = el.dataset.sp;
  let v = el.type === "checkbox" ? el.checked : el.value.trim();
  if (el.type === "number") {
    v = Math.round(Number(v));
    if (!(v >= Number(el.min) && v <= Number(el.max))) { besked(`Välj ett tal mellan ${el.min} och ${el.max}.`); rita(); return; }
  } else if (falt === "namn" && !v) { rita(); return; }
  andra("Ändrade inställningarna för slutspel", () => {
    if (arPool(t) && !t.spEgen) { t.spVal = poolforslag(t); t.spEgen = true; }
    if (falt !== "antalSlutspel") { t.spVal[Number(el.dataset.n)][falt] = v; return; }
    while (t.spVal.length > v) t.spVal.pop();
    while (t.spVal.length < v) t.spVal.push({ namn: gruppnamn(t.spVal.length), antal: 4, brons: false });
  });
}

// Dra ett lag och släpp det på ett annat
let drar = null;
document.addEventListener("dragstart", e => {
  const k = e.target.closest && e.target.closest('[data-gor="bytlag"]');
  if (k) { drar = k.dataset.id; e.dataTransfer.setData("text/plain", drar); e.dataTransfer.effectAllowed = "move"; }
});
document.addEventListener("dragover", e => { if (drar && e.target.closest('[data-gor="bytlag"]')) e.preventDefault(); });
document.addEventListener("drop", e => {
  const k = e.target.closest('[data-gor="bytlag"]');
  if (drar && k) { e.preventDefault(); bytTvaLag(drar, k.dataset.id); }
  drar = null;
});
document.addEventListener("dragend", () => { drar = null; });

// Enter i en poängruta hoppar till nästa ruta
document.addEventListener("keydown", e => {
  const sort = e.target.dataset.poang ? "[data-poang]" : e.target.dataset.tpoang ? "[data-tpoang]:not(:disabled)" : null;
  if (e.key !== "Enter" || !sort) return;
  e.preventDefault();
  const alla = [...document.querySelectorAll(sort)], nasta = alla[alla.indexOf(e.target) + 1];
  if (nasta) { nasta.focus(); nasta.select(); } else e.target.blur();
});

// Menyn i Windowsprogrammet använder samma funktioner som knapparna
if (window.datorn) window.datorn.vidMeny(val => {
  if (document.querySelector("dialog[open]")) return;
  const [typ, vad] = val.split(":");
  if (typ === "vy") { if (tavling() || ["tavling", "hjalp"].includes(vad)) { vy = vad; rita(); window.scrollTo(0, 0); } return; }
  if (!tavling() && !["nyTavling", "aterstallFil", "importRegister", "klocka"].includes(vad)) { besked("Öppna eller skapa en tävling först."); return; }
  if (vad.startsWith("import") && vad !== "importRegister") { vy = "lag"; rita(); }
  if (vad === "nyTavling") { vy = "tavling"; rita(); }
  HANDLINGAR[vad]();
});

$("angra").addEventListener("click", angra);
$("publik").addEventListener("click", oppnaPublik);
$("publikval").addEventListener("change", e => { publikVisar = e.target.value; publikNu = 0; ritaPublik(); });
// Om programmet är öppet i två flikar visas samma uppgifter i båda
window.addEventListener("storage", e => { if (e.key === LAGRING && e.newValue) { data = JSON.parse(e.newValue); uppgraderaRanking(); data.tavlingar.forEach(komplettera); angraLista = []; rita(); } });

// Menyn och knapparna i överkant ligger kvar när man rullar. De behöver veta hur högt sidhuvudet är.
new ResizeObserver(() => document.documentElement.style.setProperty("--topp", document.querySelector("header.topp").offsetHeight + "px")).observe(document.querySelector("header.topp"));
$("klocka").addEventListener("click", klockruta);

lasSparat();
lasKlocka();
rita(); visaKlocka();
