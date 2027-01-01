/* ============================================================
   TÄVLINGSDAGEN – klocka, snabbinmatning, avprickning och
   kopiering av en tidigare tävling.
   ============================================================ */

/* ---------- Ordning efter bana ---------- */

// Sorterar matcher efter bannummer: 1, 2, 2A, 2B, 3 ... Matcher utan bana hamnar sist.
function banordning(matcher) {
  const nr = m => m.bana === null || m.bana === undefined ? 9999 : parseInt(m.bana, 10);
  return matcher.slice().sort((a, b) => nr(a) - nr(b) || String(a.bana ?? "").localeCompare(String(b.bana ?? "")));
}

/* ---------- Kontroll: har något lag 13 poäng? ---------- */

const resultattext = m => `${m.p1 ?? "?"}–${m.p2 ?? "?"}`;

// Sant om matchen är klar men inget lag har 13, och ingen har godkänt resultatet.
// Spelas matcherna på tid är ett sådant resultat helt i sin ordning.
function saknar13(t, m) {
  return arKlar(m) && Math.max(m.p1, m.p2) < 13 && !t.tidsspel && m.okej !== resultattext(m);
}

// Frågar om resultatet stämmer. Svaret är sant om det får stå kvar.
async function godkannUtan13(m, resultat = resultattext(m)) {
  const svar = await valruta("Inget lag har 13 poäng", `Resultatet är ${resultat}. Stämmer det?`,
    [["nej", "Ändra"], ["tid", "Ja, alla matcher spelas på tid"], ["ja", "Ja, det stämmer", true]]);
  if (svar === "nej") return false;
  if (svar === "tid") tavling().tidsspel = true; else m.okej = resultat;
  return true;
}

// Körs när man lämnar en match, så att båda poängen hinner fyllas i först
async function kontrollera13(id) {
  const t = tavling(), m = t && allaLagrade(t).find(x => x.id === id);
  if (!m || !saknar13(t, m) || document.querySelector("dialog[open]")) return;
  const ok = await godkannUtan13(m);
  if (ok) {
    spara();
    if (vy === "omgangar" && !arPool(t)) t.omgangar[valdOmgang].matcher.forEach(x => uppdateraRad(t.omgangar[valdOmgang], x)); else uppdateraTavlor();
    return;
  }
  const ruta = document.querySelector(`[data-match="${id}"][data-poang],[data-spm="${id}"][data-tpoang]`);
  if (ruta) { ruta.focus(); ruta.select(); }
}

/* ---------- Snabbinmatning: "8 13 7" ---------- */

const SNABBTIPS = "Skriv bana och resultat, till exempel <b>8 13 7</b>. Med lagnummer: <b>L3 13 7</b>.";
const snabbruta = () => `<div class="snabb"><label>Snabbinmatning<input id="snabb" autocomplete="off" placeholder="8 13 7" aria-describedby="snabbsvar"></label><span id="snabbsvar" aria-live="polite">${SNABBTIPS}</span></div>`;

// Matcherna på den sida som visas just nu
function snabbmatcher() {
  const t = tavling();
  if (vy === "omgangar" && !arPool(t)) return t.omgangar[valdOmgang].matcher.filter(m => m.lag2).map(m => ({ m, lag1: m.lag1, lag2: m.lag2 }));
  return spelbaraNu(t).filter(l => vy === "slutspel" ? l.tavla : l.pool);
}

// Tolkar det som är skrivet. Svaret har antingen "fel" eller en match med poäng.
function snabbtolka(text) {
  const x = text.trim().match(/^(l(?:ag)?\s*)?(\d{1,3}[a-d]?)(?:[\s:,]+(\d{1,2})(?:[\s:,–-]+(\d{1,2}))?)?$/i);
  if (!x) return { fel: SNABBTIPS };
  const nyckel = x[2].toUpperCase(), lagnr = n => hittaLag(n).nr, vad = x[1] ? `lag ${nyckel}` : `bana ${nyckel}`;
  const alla = snabbmatcher().filter(l => x[1] ? String(lagnr(l.lag1)) === nyckel || String(lagnr(l.lag2)) === nyckel : String(l.m.bana ?? "") === nyckel);
  const oklara = alla.filter(l => !arKlar(l.m));
  if (!alla.length) return { fel: `Det finns ingen match att fylla i för ${vad}.` };
  if (!oklara.length) return { fel: `Matchen för ${vad} har redan resultatet ${resultattext(alla[0].m)}. Ändra det i listan.` };
  if (oklara.length > 1) return { fel: `Flera matcher väntar på ${vad}. Skriv lagnummer i stället, till exempel <b>L${lagnr(oklara[0].lag1)} 13 7</b>.` };
  const l = oklara[0], vand = !!x[1] && String(lagnr(l.lag2)) === nyckel;      // det lag man skrev får första poängen
  const a = x[3] === undefined ? null : Number(x[3]), b = x[4] === undefined ? null : Number(x[4]);
  const visa = `Bana ${esc(l.m.bana ?? "–")}: ${lagText(vand ? l.lag2 : l.lag1)} <b>${a ?? "__"} – ${b ?? "__"}</b> ${lagText(vand ? l.lag1 : l.lag2)}`;
  if (a > 13 || b > 13) return { fel: "Poängen ska vara mellan 0 och 13." };
  if (a !== null && a === b) return { fel: "Oavgjort går inte." };
  return { m: l.m, p1: vand ? b : a, p2: vand ? a : b, visa, hel: a !== null && b !== null };
}

function snabbvisa() {
  const r = snabbtolka($("snabb").value);
  $("snabbsvar").innerHTML = r.fel || r.visa + (r.hel ? ". Tryck Enter för att spara." : "");
  return r;
}

async function snabbspara() {
  const r = snabbvisa(), t = tavling(), ruta = $("snabb");
  if (r.fel || !r.hel) return;
  if (Math.max(r.p1, r.p2) < 13 && !t.tidsspel && !await godkannUtan13(r.m, `${r.p1}–${r.p2}`)) { ruta.focus(); ruta.select(); return; }
  const o = vy === "omgangar" && !arPool(t) && t.form !== "direkt" ? t.omgangar[valdOmgang] : null;
  for (const [falt, varde] of [["p1", r.p1], ["p2", r.p2]]) {
    if (o) sattPoang(o, r.m, falt, varde); else await sattTradpoang(r.m.id, falt, varde);
  }
  ruta.value = ""; ruta.focus();
  $("snabbsvar").innerHTML = `Sparat. ${r.visa}`;
}

/* ---------- Avprickning av lag och startavgift ---------- */

const kronor = n => n.toLocaleString("sv-SE") + " kr";

function avprickningstext(t) {
  const lag = t.lag.filter(l => !l.utgatt), pa = lag.filter(l => l.paPlats).length, bet = lag.filter(l => l.betalt).length;
  return `<b>${pa} av ${lag.length}</b> lag på plats · <b>${bet} av ${lag.length}</b> har betalat${t.avgift ? ` (${kronor(bet * t.avgift)} av ${kronor(lag.length * t.avgift)})` : ""}`;
}

const avprickningsruta = t => `<div class="ruta prickruta"><span id="pricktext">${avprickningstext(t)}</span>
  <label>Startavgift per lag <input type="number" min="0" max="9999" data-falt="avgift" value="${t.avgift || 0}"> kr</label>
  <button data-gor="allaPaPlats">Alla är på plats</button><button data-gor="dokument" data-dok="avprickning">Skriv ut lista</button></div>`;

const prickceller = l => ["paPlats", "betalt"].map(f =>
  `<td><input type="checkbox" data-pricka="${f}" data-id="${l.id}" ${l[f] ? "checked" : ""} ${l.utgatt ? "disabled" : ""} aria-label="${f === "betalt" ? "Betalt" : "På plats"}, ${esc(lagnamn(l))}"></td>`).join("");

function prickaAv(el) {
  const l = hittaLag(el.dataset.id), f = el.dataset.pricka;
  andra(`${lagnamn(l)}: ${f === "betalt" ? (el.checked ? "betalt" : "inte betalt") : el.checked ? "på plats" : "inte på plats"}`, () => { l[f] = el.checked; }, false);
  $("pricktext").innerHTML = avprickningstext(tavling());
}

// Det minsta antalet lag för varje typ av tävling
const minstaLag = t => ({ grupp: 3, pool: 3, cirkel: 5, mayo: 3, direkt: 4 }[t.form] || 2);

/* ---------- Klockan ---------- */

const KLOCKA = "petanque-app-v1-klocka";
// slut = tidpunkten då tiden är ute, kvar = tid som återstår när klockan är pausad
let klocka = { minuter: 45, slut: null, kvar: null, ljud: true }, signalerat = true;

function lasKlocka() {
  try { klocka = Object.assign(klocka, JSON.parse(localStorage.getItem(KLOCKA) || "{}")); } catch (fel) { /* klockan börjar om */ }
  signalerat = !klocka.slut || klocka.slut < Date.now();
}
function sparaKlocka() { try { localStorage.setItem(KLOCKA, JSON.stringify(klocka)); } catch (fel) { /* klockan går ändå */ } }

// Återstående tid i millisekunder, eller null när klockan inte används
const tidKvar = () => klocka.slut ? Math.max(0, klocka.slut - Date.now()) : klocka.kvar;
function klocktext(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Webbläsare kräver att ljudet förbereds med ett klick. Det görs när klockan startas.
let ljud = null;
function forberedLjud() {
  try { ljud = ljud || new AudioContext(); if (ljud.state === "suspended") ljud.resume(); } catch (fel) { /* datorn saknar ljud */ }
}

// Tre toner när tiden är ute
function signal() {
  forberedLjud();
  try {
    [0, .5, 1].forEach(nar => {
      const ton = ljud.createOscillator(), styrka = ljud.createGain();
      ton.frequency.value = 880; styrka.gain.value = .5;
      ton.connect(styrka).connect(ljud.destination);
      ton.start(ljud.currentTime + nar); ton.stop(ljud.currentTime + nar + .35);
    });
  } catch (fel) { /* datorn saknar ljud */ }
}

// Körs flera gånger i sekunden och visar tiden överallt
function visaKlocka() {
  const kvar = tidKvar(), ute = kvar === 0, text = kvar === null ? "" : ute ? "Tiden är ute" : klocktext(kvar);
  const satt = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
  satt($("klocka"), text ? (klocka.kvar !== null ? "Pausad " : "") + text : "Klocka");
  $("klocka").classList.toggle("ute", ute);
  satt($("klocktid"), text || klocktext(klocka.minuter * 60000));
  if (publikFonster && !publikFonster.closed) {
    const d = publikFonster.document;
    satt(d.getElementById("k"), publikVisar === "klocka" ? "" : text);
    satt(d.getElementById("storklocka"), text || klocktext(klocka.minuter * 60000));
    d.body && d.body.classList.toggle("ute", ute);
  }
  if (ute && !signalerat) { signalerat = true; if (klocka.ljud) signal(); }
}
setInterval(visaKlocka, 250);

function klockruta() {
  const d = $("klockruta"), t = tavling(), gar = !!klocka.slut && tidKvar() > 0, pausad = klocka.kvar !== null, igang = tidKvar() !== null;
  d.innerHTML = `<h2>Klocka</h2><p id="klocktid" role="timer"></p>
    <div class="falt"><label>Matchtid i minuter<input id="klockmin" type="number" min="1" max="180" value="${klocka.minuter}" ${igang ? "disabled" : ""}></label></div>
    <label class="val"><input type="checkbox" id="klockljud" ${klocka.ljud ? "checked" : ""}><span>Ljudsignal när tiden är ute</span></label>
    ${t ? `<label class="val"><input type="checkbox" id="klocktidsspel" ${t.tidsspel ? "checked" : ""}><span>Matcherna spelas på tid<br><span class="dov liten">Programmet frågar då inte när inget lag har 13 poäng.</span></span></label>` : ""}
    <div class="knappar"><button data-klocka="stang">Stäng</button>${igang ? `<button data-klocka="noll">Nollställ</button><button data-klocka="plus">+1 minut</button>` : ""}
      <button class="huvud" data-klocka="${gar ? "paus" : "start"}">${gar ? "Pausa" : pausad ? "Fortsätt" : igang ? "Starta om" : "Starta"}</button></div>`;
  visaKlocka();
  if (!d.open) d.showModal();
}

const KLOCKKNAPPAR = {
  stang() { $("klockruta").close(); },
  start() {
    forberedLjud();
    if (klocka.kvar === null) klocka.kvar = klocka.minuter * 60000;
    klocka.slut = Date.now() + klocka.kvar; klocka.kvar = null; signalerat = false;
  },
  paus() { klocka.kvar = tidKvar(); klocka.slut = null; },
  plus() {
    if (klocka.kvar !== null) klocka.kvar += 60000; else klocka.slut = Math.max(Date.now(), klocka.slut) + 60000;
    signalerat = false;
  },
  noll() { klocka.slut = klocka.kvar = null; signalerat = true; }
};

/* ---------- Knapparna till funktionerna ovan ---------- */

const DAGENS_HANDLINGAR = {
  klocka: klockruta,
  avprickning() { const t = tavling(); andra(t.avprickning ? "Stängde avprickningen" : "Öppnade avprickningen", () => { t.avprickning = !t.avprickning; }); },
  allaPaPlats() { andra("Alla lag är på plats", () => { tavling().lag.filter(l => !l.utgatt).forEach(l => { l.paPlats = true; }); }); },
  filter(k) { baraKvar = k.dataset.v === "kvar"; rita(); },

  // Ny tävling med samma inställningar som en tidigare, med eller utan lagen
  async kopieraTavling(k) {
    const g = data.tavlingar.find(t => t.id === k.dataset.id);
    const svar = await valruta("Kopiera tävlingen", `En ny tävling skapas med samma inställningar som ${g.namn}. Lottning och resultat följer inte med.`,
      [["nej", "Avbryt"], ...(g.lag.length ? [["lag", `Ta med de ${g.lag.length} lagen`]] : []), ["ja", g.lag.length ? "Bara inställningarna" : "Kopiera", true]]);
    if (svar === "nej") return;
    andra(`Kopierade tävlingen ${g.namn}`, () => {
      const t = nyTavlingsdata();
      ["plats", "klass", "lagtyp", "form", "antalOmgangar", "forstaBana", "vakantRegel", "undvikKlubb", "ommoteSista", "antalGrupper", "antalPooler", "banorPerPool",
        "forlorareUt", "spEgen", "bannamn", "perBana", "rankingval", "friSeed", "tidsspel", "avprickning", "avgift", "antalBanor"].forEach(f => { t[f] = g[f]; });
      t.spVal = JSON.parse(JSON.stringify(g.spVal));
      t.namn = g.namn;
      if (svar === "lag") t.lag = g.lag.map(l => ({ id: nyttId(), namn: l.namn, telefon: l.telefon, spelare: l.spelare.map(s => ({ ...s })), seedad: false, utgatt: false, lott: Math.random() }));
      data.tavlingar.push(t); data.aktiv = t.id; valdOmgang = null; vy = "tavling";
    });
    const f = document.querySelector('[data-falt="namn"]'); f.focus(); f.select();
    besked("Kopian är skapad med dagens datum. Kontrollera namn och datum.");
  }
};

document.addEventListener("click", e => {
  const k = e.target.closest("[data-klocka]");
  if (!k) return;
  KLOCKKNAPPAR[k.dataset.klocka](); sparaKlocka(); visaKlocka();
  if (k.dataset.klocka !== "stang") klockruta();
});

document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.pricka) prickaAv(el);
  if (el.id === "klockmin") {
    const n = Math.round(Number(el.value));
    if (n >= 1 && n <= 180) klocka.minuter = n; else { el.value = klocka.minuter; besked("Välj mellan 1 och 180 minuter."); }
    sparaKlocka(); visaKlocka();
  }
  if (el.id === "klockljud") { klocka.ljud = el.checked; sparaKlocka(); }
  if (el.id === "klocktidsspel") { andra(el.checked ? "Matcherna spelas på tid" : "Matcherna spelas till 13", () => { tavling().tidsspel = el.checked; }); }
  if (el.id === "ordning") { ordning = el.value; rita(); }
});

document.addEventListener("input", e => { if (e.target.id === "snabb") snabbvisa(); });

document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.id === "snabb") { e.preventDefault(); snabbspara(); }
  if (e.key === "F2" && $("snabb") && !document.querySelector("dialog[open]")) { e.preventDefault(); $("snabb").focus(); $("snabb").select(); }
});

// När markören lämnar en match kontrolleras att något lag har 13
document.addEventListener("focusout", e => {
  const id = e.target.dataset && (e.target.dataset.match && e.target.dataset.poang ? e.target.dataset.match : e.target.dataset.tpoang && e.target.dataset.spm);
  if (!id) return;
  const rad = e.target.closest("[data-rad],[data-tm]");
  // Vänta tills poängen är sparad och den nya rutan har fått markören
  setTimeout(() => { if (document.hasFocus() && !(rad && rad.contains(document.activeElement))) kontrollera13(id); }, 30);
});
