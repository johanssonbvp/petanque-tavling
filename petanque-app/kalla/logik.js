/* ============================================================
   LOGIK – alla regler och uträkningar.
   Den här delen ritar ingenting på skärmen. Den tar emot en
   tävling och räknar ut lottning och ställning.
   ============================================================ */

// Slumpar ordningen i en lista (som att blanda en kortlek)
function blanda(lista) {
  const ny = lista.slice();
  for (let i = ny.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ny[i], ny[j]] = [ny[j], ny[i]];
  }
  return ny;
}

// Skapar ett eget id-nummer åt till exempel ett lag
function nyttId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------- Läsa filer ---------- */

// Gör om filens innehåll till text. SBF Online använder ett äldre
// sätt att spara å, ä och ö, så vi provar det nya sättet först.
function avkodaText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (fel) {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// Delar upp texten i rader och kolumner
function delaUppRader(text) {
  const rader = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).filter(r => r.trim() !== "");
  if (rader.length === 0) return [];
  const antal = tecken => rader[0].split(tecken).length;
  const skiljetecken = [";", "\t", ","].sort((a, b) => antal(b) - antal(a))[0];
  return rader.map(r => r.split(skiljetecken).map(c => c.trim().replace(/^"(.*)"$/, "$1").trim()));
}

// Anmälningsfil: förnamn; efternamn; licens; klubb för varje spelare,
// därefter ett tomt fält och ett telefonnummer.
function lasAnmalningar(text) {
  const lag = [], fel = [];
  delaUppRader(text).forEach((k, radnr) => {
    let telefon = "";
    const sista = k[k.length - 1] || "";
    let falt = k.slice();
    // Sista fältet är telefon när det ligger utanför spelarnas fyra kolumner
    if (k.length % 4 !== 0) {
      if (/^[\d\s+()\-]{5,}$/.test(sista)) telefon = sista;
      falt = k.slice(0, Math.floor(k.length / 4) * 4);
    }
    const spelare = [];
    for (let i = 0; i + 3 < falt.length && spelare.length < 3; i += 4) {
      const [fornamn, efternamn, licens, klubb] = falt.slice(i, i + 4);
      // Ett riktigt namn måste innehålla minst en bokstav
      if (!/\p{L}/u.test(fornamn + efternamn)) continue;
      spelare.push({ namn: (fornamn + " " + efternamn).trim(), fornamn, efternamn, licens, klubb });
    }
    const rimlig = spelare.length > 0 && spelare.every(s => s.licens === "" || /\d/.test(s.licens));
    if (rimlig) lag.push({ spelare, telefon });
    else fel.push(radnr + 1);
  });
  return { lag, fel };
}

// Spelarregister: licens; klubb; förnamn; efternamn (eventuella fler kolumner används inte)
function lasSpelarregister(text) {
  const spelare = [];
  delaUppRader(text).forEach(k => {
    if (k.length >= 4 && /^\d{1,6}$/.test(k[0]) && /\p{L}/u.test(k[2])) spelare.push([k[0], k[2], k[3], k[1]]);
    else if (k.length >= 4 && /^\d{1,6}$/.test(k[2]) && /\p{L}/u.test(k[0])) spelare.push([k[2], k[0], k[1], k[3]]);
  });
  return spelare;
}

// Rankinglista: förnamn; efternamn; licens; klubb; poäng
function lasRanking(text) {
  const ranking = {};
  let antal = 0;
  const fel = [];
  delaUppRader(text).forEach((k, radnr) => {
    if (k.length === 5 && /^\d+$/.test(k[2]) && /^\d+([.,]\d+)?$/.test(k[4])) {
      ranking[k[2]] = Number(k[4].replace(",", "."));
      antal++;
    } else fel.push(radnr + 1);
  });
  return { ranking, antal, fel };
}

/* ---------- Lag ---------- */

function lagnamn(lag) {
  return lag.namn || lag.spelare.map(s => s.namn).join(" / ");
}

function klubbar(lag) {
  return [...new Set(lag.spelare.map(s => s.klubb).filter(Boolean))];
}

// Klubben som lottningen tar hänsyn till. Mixade lag (MXD), alltså lag med
// spelare från olika klubbar, lottas fritt och får därför en tom lista.
function lottningsklubb(lag) {
  const k = klubbar(lag);
  return k.length === 1 && k[0].toUpperCase() !== "MXD" ? k : [];
}

// Lagets ranking är summan av spelarnas rankingpoäng
function lagranking(lag, ranking) {
  return lag.spelare.reduce((summa, s) => summa + (ranking[s.licens] || 0), 0);
}

/* ---------- Matcher ---------- */

// En match är klar när båda lagen har poäng och det finns en vinnare
function arKlar(match) {
  return match.p1 !== null && match.p2 !== null && match.p1 !== match.p2;
}

function omgangKlar(omgang) {
  return omgang.matcher.every(arKlar);
}

/* ---------- Ställning ---------- */

function raknaStallning(tavling, tillOmgang) {
  const antal = tillOmgang === undefined ? tavling.omgangar.length : tillOmgang;
  const rad = {};
  tavling.lag.forEach(l => {
    rad[l.id] = { lag: l, spelade: 0, vinster: 0, plus: 0, minus: 0, diff: 0,
      bhn: 0, fbhn: 0, mott: [], vakanta: 0, inbordes: {}, niva: 0 };
  });

  // Hjälpare: ger lag med exakt samma värden samma nivå (0 är bäst)
  function satNiva(jamfor) {
    const alla = Object.values(rad).sort(jamfor);
    let niva = -1;
    const nya = alla.map((r, i) => {
      if (i === 0 || jamfor(alla[i - 1], r) !== 0) niva++;
      return niva;
    });
    alla.forEach((r, i) => { r.niva = nya[i]; });
  }

  for (let o = 0; o < antal; o++) {
    tavling.omgangar[o].matcher.forEach(m => {
      if (!arKlar(m)) return;
      let a = rad[m.lag1], b = m.lag2 ? rad[m.lag2] : null, [pa, pb] = [m.p1, m.p2];
      // Ett lag som har brutit kan få sina resultat strukna. Matcher som det redan
      // spelat räknas då inte. En walkover räknas som vakant motstånd för det andra laget.
      if (a.lag.struket || (b && b.lag.struket)) {
        if (!m.wo || (a.lag.struket && (!b || b.lag.struket))) return;
        if (a.lag.struket) { a = b; [pa, pb] = [pb, pa]; }
        b = null;
      }
      a.spelade++; a.plus += pa; a.minus += pb; a.diff += pa - pb;
      if (pa > pb) a.vinster++;
      if (b) {
        b.spelade++; b.plus += m.p2; b.minus += m.p1; b.diff += m.p2 - m.p1;
        if (m.p2 > m.p1) b.vinster++;
        a.mott.push(b.lag.id); b.mott.push(a.lag.id);
        const vinnare = m.p1 > m.p2 ? a : b, forlorare = m.p1 > m.p2 ? b : a;
        const f = vinnare.inbordes, g = forlorare.inbordes;
        f[forlorare.lag.id] = (f[forlorare.lag.id] || 0) + 1;
        g[vinnare.lag.id] = (g[vinnare.lag.id] || 0) - 1;
      } else a.vakanta++;
    });
    // Vanlig Monrad: vinster, klotdifferens, ställningen omgången före
    if (tavling.form === "monrad")
      satNiva((x, y) => y.vinster - x.vinster || y.diff - x.diff || x.niva - y.niva);
  }

  if (tavling.form === "swiss") {
    const alla = Object.values(rad);
    // Buchholz: summan av motståndarnas vinster
    alla.forEach(r => { r.bhn = r.mott.reduce((s, id) => s + rad[id].vinster, 0); });
    // Fin-Buchholz: summan av motståndarnas Buchholz
    alla.forEach(r => { r.fbhn = r.mott.reduce((s, id) => s + rad[id].bhn, 0); });
    const ordning = (x, y) => y.vinster - x.vinster || y.bhn - x.bhn || y.fbhn - x.fbhn || y.diff - x.diff;

    if (tavling.vakantRegel === "lagst" && alla.some(r => r.vakanta)) {
      // Vakant räknas som ett möte med det lägst rankade laget
      const nedifran = alla.slice().sort((x, y) => -ordning(x, y) || y.lag.lott - x.lag.lott);
      const varden = new Map(alla.map(r => {
        const sist = nedifran.find(x => x !== r);
        return [r, sist ? { v: sist.vinster, b: sist.bhn } : { v: 0, b: 0 }];
      }));
      alla.forEach(r => { r.bhn += r.vakanta * varden.get(r).v; });
      alla.forEach(r => {
        r.fbhn = r.mott.reduce((s, id) => s + rad[id].bhn, 0) + r.vakanta * varden.get(r).b;
      });
    }
    satNiva(ordning);
  }

  // Lag som fortfarande är helt lika: inbördes möte om de bara är två, annars lott
  const grupper = {};
  Object.values(rad).forEach(r => (grupper[r.niva] = grupper[r.niva] || []).push(r));
  const resultat = [];
  Object.keys(grupper).map(Number).sort((a, b) => a - b).forEach(n => {
    const g = grupper[n].sort((x, y) => x.lag.lott - y.lag.lott);
    if (g.length === 2) {
      const mellan = g[0].inbordes[g[1].lag.id] || 0;
      if (mellan < 0) g.reverse();
      if (mellan === 0) g.forEach(r => { r.lottad = true; });
    } else if (g.length > 2) g.forEach(r => { r.lottad = true; });
    resultat.push(...g);
  });

  // Lag som har utgått placeras sist
  const ordnad = resultat.filter(r => !r.lag.utgatt).concat(resultat.filter(r => r.lag.utgatt));
  ordnad.forEach((r, i) => { r.plats = i + 1; });
  return ordnad;
}

/* ---------- Lottning ---------- */

// Räknar hur många gånger lagen har mötts. Nyckeln är "lagA|lagB".
function tidigareMoten(tavling) {
  const moten = {};
  tavling.omgangar.forEach(o => o.matcher.forEach(m => {
    if (!m.lag2) return;
    [m.lag1 + "|" + m.lag2, m.lag2 + "|" + m.lag1].forEach(n => { moten[n] = (moten[n] || 0) + 1; });
  }));
  return moten;
}

// Hittar den bästa kombinationen av matcher när ALLA lag vägs samtidigt.
// "kostnad" säger hur olämplig en match är: lägre tal är bättre.
function basttParning(antalLag, kostnad) {
  const tak = 1e12, par = [];
  for (let a = 0; a < antalLag; a++)
    for (let b = a + 1; b < antalLag; b++)
      par.push([a, b, tak - Math.round(kostnad(a, b))]);
  if (antalLag === 0) return [];
  const partner = blossom(par, true);
  const ut = [];
  for (let a = 0; a < antalLag; a++) if (partner[a] > a) ut.push([a, partner[a]]);
  return ut;
}

const OMMOTE = 1e9; // Mycket hög kostnad: lag ska inte mötas två gånger

function lottaOmgang(tavling) {
  const nr = tavling.omgangar.length + 1;
  const sista = nr === tavling.antalOmgangar && tavling.form !== "direkt";
  const stallning = raknaStallning(tavling);
  let lag = stallning.filter(r => !r.lag.utgatt);
  if (nr === 1) lag = blanda(lag);
  const moten = tidigareMoten(tavling);
  const fritt = sista && tavling.ommoteSista;
  const mott = (a, b) => moten[a.lag.id + "|" + b.lag.id] || 0;

  // Hur olämplig är en match mellan två lag?
  function kostnad(a, b, i, j) {
    let k = fritt ? 0 : mott(a, b) * OMMOTE;
    if (nr === 1) {
      if (a.lag.seedad && b.lag.seedad) k += 1e7;           // seedade lag möts inte
      const ka = lottningsklubb(a.lag);
      if (tavling.undvikKlubb && lottningsklubb(b.lag).some(x => ka.includes(x))) k += 1e5;
      return k + Math.random() * 1000;                       // i övrigt fri lottning
    }
    if (tavling.form === "swiss")                            // lotta inom samma vinstgrupp
      return k + (a.vinster - b.vinster) ** 2 * 1e5 + Math.random() * 1000;
    return k + (i - j) ** 2;                                 // Monrad: nära varandra i tabellen
  }

  function parna(lista) {
    const par = basttParning(lista.length, (i, j) => kostnad(lista[i], lista[j], i, j));
    return par.map(([i, j]) => [lista[i], lista[j]]);
  }
  const antalOmmoten = par => fritt ? 0 : par.filter(([a, b]) => mott(a, b)).length;

  let vakant = null, par;
  if (lag.length % 2 === 1) {
    // Udda antal: sist placerade lag som inte redan haft vakant får stå över
    const nedifran = lag.slice().reverse();
    if (nr === 1) nedifran.sort((a, b) => (a.lag.seedad ? 1 : 0) - (b.lag.seedad ? 1 : 0));
    const minst = Math.min(...nedifran.map(r => r.vakanta));
    const kandidater = nedifran.filter(r => r.vakanta === minst);
    let bast = Infinity;
    for (const k of kandidater) {
      const forsok = parna(lag.filter(r => r !== k)), n = antalOmmoten(forsok);
      if (n < bast) { bast = n; vakant = k; par = forsok; }
      if (n === 0) break;
    }
  } else par = parna(lag);

  // Matcherna sorteras så att de högst placerade lagen står först
  par.sort((x, y) => Math.min(x[0].plats, x[1].plats) - Math.min(y[0].plats, y[1].plats));
  const banor = fordelaBanor(tavling, par);
  const matcher = par.map(([a, b], i) => ({
    id: nyttId(), lag1: a.lag.id, lag2: b.lag.id, p1: null, p2: null, bana: banor[i]
  }));
  if (vakant) matcher.push({ id: nyttId(), lag1: vakant.lag.id, lag2: null, p1: 13, p2: 7, bana: null });
  return { omgang: { nr, matcher }, ommoten: antalOmmoten(par) };
}

// Banor i följd. Med två matcher per bana blir det 1A, 1B, 2A, 2B och så vidare.
function banlista(forsta, antal, perBana) {
  return Array.from({ length: antal }, (_, i) => perBana === 2 ? `${forsta + Math.floor(i / 2)}${"AB"[i % 2]}` : forsta + i);
}

// Delar ut banor så att lagen i möjligaste mån slipper samma bana igen
function fordelaBanor(tavling, par) {
  const spelat = {};
  tavling.omgangar.forEach(o => o.matcher.forEach(m => [m.lag1, m.lag2].forEach(id => {
    if (id && m.bana) { const n = id + "|" + parseInt(m.bana, 10); spelat[n] = (spelat[n] || 0) + 1; }
  })));
  const banor = banlista(tavling.forstaBana, par.length, tavling.perBana);
  const n = par.length, ut = new Array(n);
  if (n === 0) return ut;
  const gamla = (i, b) => par[i].reduce((s, r) => s + (spelat[r.lag.id + "|" + parseInt(b, 10)] || 0), 0);
  // Samma metod som i lottningen, men här paras matcher ihop med banor
  const kanter = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++)
    kanter.push([i, n + j, 1e6 - gamla(i, banor[j]) * 1000 - Math.floor(Math.random() * 100)]);
  const partner = blossom(kanter, true);
  // Räcker inte banorna får matchen vänta tills en bana blir ledig
  const slut = tavling.antalBanor ? tavling.forstaBana + tavling.antalBanor : Infinity;
  for (let i = 0; i < n; i++) { const b = banor[partner[i] - n]; ut[i] = parseInt(b, 10) < slut ? b : null; }
  return ut;
}
