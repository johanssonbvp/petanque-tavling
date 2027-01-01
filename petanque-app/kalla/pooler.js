/* ============================================================
   POOLSPEL, CIRKELPOOL, MAYO OCH DIREKTUTSLAGNING
   I de här formerna lottas slutspelet samtidigt som grundspelet.
   Slutspelets platser pekar då på en placering, till exempel
   "P:3:1" = 1:an i pool 3, eller "V:id" = vinnaren i en match.
   "S:id" = förloraren i en match. Stod laget över i omgång 1 gäller det
   i stället lagets första match i A-slutspelet, så att alla får minst två matcher.
   Rätt lag fylls i automatiskt när placeringen är klar.
   ============================================================ */

const VAKANT = "vakant";                       // en plats där det inte finns något lag
const POOLFORMER = ["pool", "cirkel", "mayo"];
const arPool = t => POOLFORMER.includes(t.form);
const harPekare = t => arPool(t) || t.form === "direkt";
const arPekare = v => typeof v === "string" && /^[PVFS]:/.test(v);
const arLottad = t => t.omgangar.length > 0 || t.pooler.length > 0;

const poolgranser = antal => ({ min: Math.ceil(antal / 4), max: Math.max(1, Math.floor(antal / 2)) });

function lottaPooler(tavling, antal) {
  return lottaGrupper(tavling, antal).map((g, i) => {
    const l = g.lag, platser = l.length === 2 ? [l[0], null, l[1], null] : [l[0], l[1] || null, l[2] || null, l[3] || null];
    const per = tavling.banorPerPool || 1, bas = tavling.forstaBana + i * per;
    const matcher = Array.from({ length: tavling.form === "mayo" ? 4 : 5 }, nyMatch);
    // Match 1, vinnarna och skiljematchen på första banan, övriga på den andra
    matcher.forEach((m, n) => { m.bana = bas + (n % 2 && per > 1 ? 1 : 0); });
    return { nr: i + 1, platser, matcher };
  });
}

// Vem vann och vem förlorade? Finns det inget motståndarlag vinner laget direkt.
function poolmatch(m, lag1, lag2) {
  let vinnare = null, forlorare = null;
  const v1 = lag1 === VAKANT, v2 = lag2 === VAKANT;
  if (v1 || v2) { vinnare = v1 ? lag2 : lag1; forlorare = VAKANT; }
  else if (lag1 && lag2 && arKlar(m)) [vinnare, forlorare] = m.p1 > m.p2 ? [lag1, lag2] : [lag2, lag1];
  return { m, lag1, lag2, vakant: v1 || v2, vinnare, forlorare };
}

// Räknar ut alla poolers matcher och placeringar
function raknaPooler(tavling) {
  const ut = tavling.pooler.map(p => {
    const [a, b, c, d] = p.platser.map(x => x || VAKANT), m = p.matcher;
    const m1 = poolmatch(m[0], a, b), m2 = poolmatch(m[1], c, d);
    const v = poolmatch(m[2], m1.vinnare, m2.vinnare), f = poolmatch(m[3], m1.forlorare, m2.forlorare);
    return { pool: p, matcher: [m1, m2, v, f] };
  });
  ut.forEach((p, i) => {
    const [, , v, f] = p.matcher;
    if (tavling.form === "mayo") { p.placeringar = [v.vinnare, v.forlorare, f.vinnare, f.forlorare]; return; }
    // I cirkelpool kommer motståndaren i skiljematchen från poolen före
    const fran = tavling.form === "cirkel" ? ut[(i + ut.length - 1) % ut.length] : p;
    const s = poolmatch(p.pool.matcher[4], v.forlorare, fran.matcher[3].vinnare);
    p.matcher.push(s);
    p.placeringar = [v.vinnare, s.vinnare, s.forlorare, f.forlorare];
  });
  return ut;
}

const poolmatchnamn = i => ["Match 1", "Match 2", "Vinnarna", "Förlorarna", "Skiljematch"][i];

// Alla placeringar som kan gå till slutspel, i ordning: 1:or, 2:or, 3:or och 4:or.
// Pooler med högt seedade lag kommer först, resten i lottad ordning.
function pekarordning(tavling) {
  const lag = Object.fromEntries(tavling.lag.map(l => [l.id, l]));
  const seed = idn => Math.min(...idn.map(id => (lag[id] && Number(lag[id].seedad)) || 999));
  if (tavling.form === "direkt") {
    const m = blanda(tavling.omgangar[0].matcher).sort((a, b) => seed([a.lag1, a.lag2]) - seed([b.lag1, b.lag2]));
    const klubb = x => [x.lag1, x.lag2].filter(Boolean).flatMap(id => lottningsklubb(lag[id]));
    return { vinnare: m.map(x => ({ lag: { id: "V:" + x.id }, klubb: klubb(x) })),
      forlorare: m.filter(x => x.lag2).concat(m.filter(x => !x.lag2)).map(x => ({ lag: { id: "S:" + x.id }, klubb: klubb(x) })) };
  }
  const p = blanda(raknaPooler(tavling)).sort((a, b) => seed(a.pool.platser) - seed(b.pool.platser));
  const n = tavling.pooler.length;
  return [0, 1, 2, 3].flatMap(i => p.filter(x => x.placeringar[i] !== VAKANT).map(x => ({
    lag: { id: `P:${x.pool.nr}:${i + 1}` }, gruppplats: i + 1, grupp: x.pool.nr,
    // I cirkelpool kan 2:an och 3:an ha börjat i poolen före
    extra: tavling.form === "cirkel" && (i === 1 || i === 2) ? (x.pool.nr + n - 2) % n + 1 : null
  })));
}

// Gör om en pekare till ett lag. Svaret är null så länge platsen inte är avgjord.
function skapaLosare(tavling) {
  if (!harPekare(tavling)) return v => v;
  const pooler = arPool(tavling) ? raknaPooler(tavling) : [];
  const matcher = Object.fromEntries(tavling.omgangar.flatMap(o => o.matcher).map(m => [m.id, m]));
  return v => {
    if (!arPekare(v)) return v;
    const [typ, a, b] = v.split(":");
    if (typ === "P") return pooler[a - 1] ? pooler[a - 1].placeringar[b - 1] : null;
    const m = matcher[a];
    if (m && typ === "S" && !m.lag2) return forlustEfterVakant(tavling, m);
    if (!m || !arKlar(m)) return null;
    const vann1 = m.p1 > m.p2;
    return (typ === "V" ? (vann1 ? m.lag1 : m.lag2) : (vann1 ? m.lag2 : m.lag1)) || VAKANT;
  };
}

// Laget som stod över i omgång 1 går till B-slutspelet om det förlorar sin första match i A.
// Gäller inte finalen, och inte semifinalen när det finns en match om tredje pris.
function forlustEfterVakant(tavling, m) {
  const a = tavling.slutspel && tavling.slutspel.tavlor.find(tv => tv.platser.includes("V:" + m.id));
  if (!a) return null;
  const { ronder } = raknaTavla(a, tavling), sista = ronder.length - (a.brons ? 2 : 1);
  let i = a.platser.indexOf("V:" + m.id);
  for (let r = 0; r < sista; r++) {
    i = Math.floor(i / 2);
    const l = ronder[r][i];
    if (l.frilott) continue;
    return !l.vinnare ? null : l.forlorare === m.lag1 ? m.lag1 : VAKANT;
  }
  return VAKANT;
}

/* ---------- Lag som bryter ---------- */

// Ospelade matcher mot ett lag som har utgått blir walkover, 13–7. Återinförs laget,
// eller får matchen andra lag genom en rättelse, tas walkovern bort igen.
function raknaWalkover(tavling) {
  const ute = new Set(tavling.lag.filter(l => l.utgatt).map(l => l.id));
  const satt = (m, lag1, lag2) => {
    const fel = m.wo && (!(ute.has(lag1) || ute.has(lag2)) || (m.p1 > m.p2) !== (!ute.has(lag1) || ute.has(lag2)));
    if (fel) tomMatch(m);
    if (harPoang(m) || !(ute.has(lag1) || ute.has(lag2))) return fel;
    // Har båda utgått räknas det första som vinnare, så att tävlingen kan fortsätta
    const forst = !ute.has(lag1) || ute.has(lag2);
    m.p1 = forst ? 13 : 7; m.p2 = forst ? 7 : 13; m.wo = true;
    return true;
  };
  if (!harPekare(tavling)) tavling.omgangar.forEach((o, i) => {
    // Avslutade omgångar och grundspel som redan gett ett slutspel ändras inte
    const last = tavling.slutspel || (tavling.form !== "grupp" && i < tavling.omgangar.length - 1);
    o.matcher.forEach(m => { if (m.lag2 && !(last && harPoang(m))) satt(m, m.lag1, m.lag2); });
  });
  // En walkover kan göra nästa match klar, så listan gås igenom tills inget mer händer
  for (let varv = 0; varv < 40; varv++)
    if (!allaSpelmatcher(tavling).some(l => riktigtLag(l.lag1) && riktigtLag(l.lag2) ? satt(l.m, l.lag1, l.lag2) : l.m.wo && (tomMatch(l.m), true))) break;
}

const riktigtLag = id => !!id && id !== VAKANT;

/* ---------- Lediga banor ---------- */

// Ger väntande matcher en bana när det finns en ledig. Används när antalet banor är angivet.
// Poolspelets matcher har egna banor, men räknas som upptagna.
function delaLedigaBanor(tavling) {
  const ut = [];
  if (!tavling.antalBanor) return ut;
  const upptagen = (b, lista) => lista.some(m => m.bana && (String(m.bana) === String(b)
    || (parseInt(m.bana, 10) === parseInt(b, 10) && (/^\d+$/.test(m.bana) || /^\d+$/.test(b)))));
  const fyll = (spelas, per) => {
    const banor = banlista(tavling.forstaBana, tavling.antalBanor * per, per);
    spelas.filter(l => !l.pool && !l.m.bana).forEach(l => {
      const b = banor.find(x => !upptagen(x, spelas.map(y => y.m)));
      if (b !== undefined) { l.m.bana = b; ut.push(l); }
    });
  };
  if (!harPekare(tavling)) tavling.omgangar.forEach(o =>
    fyll(o.matcher.filter(m => m.lag2 && !arKlar(m)).map(m => ({ m, lag1: m.lag1, lag2: m.lag2 })), tavling.perBana || 1));
  const spelas = allaSpelmatcher(tavling).filter(l => riktigtLag(l.lag1) && riktigtLag(l.lag2) && !arKlar(l.m));
  fyll(spelas, tavling.form === "direkt" && spelas.every(l => l.grund) ? tavling.perBana || 1 : 1);
  return ut;
}

// Antalet banor har ändrats efter lottningen: dela ut banorna på nytt till ospelade matcher
function nyttAntalBanor(tavling) {
  const slut = tavling.forstaBana + tavling.antalBanor;
  if (tavling.antalBanor) {
    allaSpelmatcher(tavling).forEach(l => { if (l.tavla && !arKlar(l.m) && !(riktigtLag(l.lag1) && riktigtLag(l.lag2))) l.m.bana = null; });
    tavling.omgangar.flatMap(o => o.matcher).concat(tavling.slutspel ? tavling.slutspel.tavlor.flatMap(allaMatcher) : [])
      .forEach(m => { if (!arKlar(m) && parseInt(m.bana, 10) >= slut) m.bana = null; });
    return;
  }
  // Obegränsat antal: väntande matcher får banorna efter de högsta i omgången
  const fyll = lista => lista.filter(m => !m.bana && !arKlar(m)).forEach(m => { m.bana = Math.max(tavling.forstaBana - 1, ...lista.map(x => parseInt(x.bana, 10) || 0)) + 1; });
  tavling.omgangar.forEach(o => fyll(o.matcher.filter(m => m.lag2)));
  if (tavling.slutspel) for (let r = 0; r < 8; r++) fyll(tavling.slutspel.tavlor.flatMap(tv => (tv.ronder[r] || []).concat(tv.brons && r === tv.ronder.length - 1 ? tv.brons : [])));
}

/* ---------- Alla matcher som hänger ihop ---------- */

// En lista över pooler, grundspel (vid direktutslagning) och slutspel med
// lagen i varje match. Används för att se vad en rättelse påverkar.
function allaSpelmatcher(tavling) {
  const ut = [];
  if (arPool(tavling)) raknaPooler(tavling).forEach(p => p.matcher.forEach((l, i) =>
    ut.push({ ...l, namn: `Pool ${p.pool.nr}, ${poolmatchnamn(i).toLowerCase()}`, pool: p.pool.nr, spelbar: !l.vakant })));
  if (tavling.form === "direkt") tavling.omgangar.forEach(o => o.matcher.forEach(m => {
    if (m.lag2) ut.push({ ...matchlage(m, m.lag1, m.lag2, false, 0, 0), namn: "Omgång 1", grund: true, spelbar: true });
  }));
  if (tavling.slutspel) tavling.slutspel.tavlor.forEach(tv => {
    const x = raknaTavla(tv, tavling);
    x.ronder.flat().concat(x.brons || []).forEach(l => ut.push({ ...l, tavla: tv,
      namn: `${tv.namn}-slutspel, ${rondnamn(tv, l.r).toLowerCase()}`, spelbar: !l.frilott }));
  });
  return ut;
}

const deltagarkarta = t => Object.fromEntries(allaSpelmatcher(t).map(l => [l.m.id, l.lag1 + "|" + l.lag2]));

// Vilka redan spelade matcher får andra lag när "andring" görs?
// Ändringen provas på en kopia, så inget händer på riktigt.
function berordaMatcher(tavling, andring, undanta) {
  const prov = JSON.parse(JSON.stringify(tavling));
  const fore = deltagarkarta(tavling);
  andring(prov);
  raknaWalkover(prov);
  const efter = deltagarkarta(prov);
  return allaSpelmatcher(tavling).filter(l => l.m.id !== undanta && harPoang(l.m) && !l.m.wo && fore[l.m.id] !== efter[l.m.id]);
}

/* ---------- Lagnummer ---------- */

// Lagen numreras i den ordning de lottas: lag 1, lag 2 och så vidare
function numrera(tavling) {
  const ordning = tavling.pooler.flatMap(p => p.platser).concat(tavling.grupper.flatMap(g => g.lag),
    tavling.omgangar.slice(0, 1).flatMap(o => o.matcher.flatMap(m => [m.lag1, m.lag2]))).filter(Boolean);
  let hogst = Math.max(0, ...tavling.lag.map(l => l.nr || 0));
  ordning.forEach(id => { const l = tavling.lag.find(x => x.id === id); if (!l.nr) l.nr = ++hogst; });
}

// Lag som är anmälda men inte inlottade
function oplacerade(tavling) {
  const med = new Set(tavling.pooler.flatMap(p => p.platser).concat(tavling.grupper.flatMap(g => g.lag),
    tavling.omgangar.flatMap(o => o.matcher.flatMap(m => [m.lag1, m.lag2]))));
  return tavling.lag.filter(l => !l.utgatt && !med.has(l.id));
}

/* ---------- Resultatfil och slutplaceringar ---------- */

// Placeringar som [plats, nummer bland delade platser, lag-id]
function placeringslista(tavling, tavla) {
  if (!tavla) return raknaStallning(tavling).filter(r => !r.lag.utgatt).map(r => [r.plats, 1, r.lag.id]);
  const antal = {};
  return slutresultat(tavla, tavling).map(([p, id]) => {
    const plats = parseInt(p, 10);
    antal[plats] = (antal[plats] || 0) + 1;
    return [plats, antal[plats], id];
  });
}

function delaNamn(s) {
  if (s.fornamn && s.namn === `${s.fornamn} ${s.efternamn}`) return [s.fornamn, s.efternamn];
  const [f, ...e] = s.namn.split(" ");
  return [f, e.join(" ")];
}

// Texten i resultatfilen till SBF Online: antal lag, sedan en rad per spelare
function sbfText(tavling, tavla, tillPlats) {
  const rader = [String(tavling.lag.filter(l => l.nr || !arLottad(tavling)).length)];
  let i = 1;
  placeringslista(tavling, tavla).filter(([p]) => p <= tillPlats).forEach(([p, n, id]) => {
    tavling.lag.find(l => l.id === id).spelare.forEach(s => {
      const [f, e] = delaNamn(s), ren = x => String(x || "").replace(/[;*_\r\n]/g, " ").trim();
      rader.push(`${p}:${n}: ${ren(s.namn)}, ${ren(s.licens)}, ${ren(s.klubb)};${i++}_${ren(s.licens)}*FN${ren(f)}*SN${ren(e)}`);
    });
  });
  return rader.join("\r\n") + "\r\n";
}

// SBF Online använder den äldre teckenkodningen, där å, ä och ö är en byte var
function tillWindows1252(text) {
  return new Uint8Array([...text.normalize("NFC")].map(c => c.codePointAt(0) < 256 ? c.codePointAt(0) : 63));
}
