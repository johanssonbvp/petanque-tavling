/* ============================================================
   GRUPPSPEL OCH SLUTSPEL – regler och uträkningar.
   ============================================================ */

/* ---------- Gruppspel ---------- */

// Delar in lagen i grupper. Seedade lag sprids ut och lag från samma
// klubb hamnar i olika grupper när det är möjligt.
function lottaGrupper(tavling, antalGrupper) {
  const lag = blanda(tavling.lag.filter(l => !l.utgatt));
  lag.sort((a, b) => (Number(a.seedad) || 999) - (Number(b.seedad) || 999));
  const grupper = Array.from({ length: antalGrupper }, () => []);
  const krock = (l, g) => tavling.undvikKlubb
    ? g.filter(x => x !== l && lottningsklubb(x).some(k => lottningsklubb(l).includes(k))).length : 0;
  lag.forEach(l => {
    const minst = Math.min(...grupper.map(g => g.length));
    const val = blanda(grupper.filter(g => g.length === minst));
    val.sort((a, b) => krock(l, a) - krock(l, b));
    val[0].push(l);
  });
  // Byt plats på lag så länge det ger färre klubbkrockar
  let battre = tavling.undvikKlubb, varv = 0;
  while (battre && varv++ < 50) {
    battre = false;
    for (let a = 0; a < grupper.length; a++) for (let b = a + 1; b < grupper.length; b++)
      for (let i = 0; i < grupper[a].length; i++) for (let j = 0; j < grupper[b].length; j++) {
        const x = grupper[a][i], y = grupper[b][j];
        if (!!x.seedad !== !!y.seedad) continue;
        const fore = krock(x, grupper[a]) + krock(y, grupper[b]);
        grupper[a][i] = y; grupper[b][j] = x;
        if (krock(y, grupper[a]) + krock(x, grupper[b]) < fore) battre = true;
        else { grupper[a][i] = x; grupper[b][j] = y; }
      }
  }
  return grupper.map((g, i) => ({ namn: gruppnamn(i), lag: g.map(l => l.id) }));
}

// 0 blir A, 1 blir B ... 26 blir AA
function gruppnamn(i) {
  return (i >= 26 ? gruppnamn(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26);
}

// Skapar alla omgångar så att alla i gruppen möter alla en gång.
// Första laget sitter still och de andra flyttar ett steg per omgång.
function gruppschema(tavling, grupper) {
  const omgangar = [], kopia = { ...tavling, omgangar };
  const lista = grupper.map(g => g.lag.length % 2 ? g.lag.concat(null) : g.lag.slice());
  const antal = Math.max(...lista.map(l => l.length - 1));
  for (let o = 0; o < antal; o++) {
    const par = [];
    lista.forEach((l, gi) => {
      if (o >= l.length - 1) return;
      const n = l.length, plats = [l[0]];
      for (let i = 0; i < n - 1; i++) plats.push(l[1 + (i + o) % (n - 1)]);
      for (let i = 0; i < n / 2; i++) {
        const a = plats[i], b = plats[n - 1 - i];
        if (a && b) par.push({ a, b, grupp: grupper[gi].namn });  // saknas motståndare står laget över
      }
    });
    const banor = fordelaBanor(kopia, par.map(p => [{ lag: { id: p.a } }, { lag: { id: p.b } }]));
    omgangar.push({ nr: o + 1, ommoten: 0, matcher: par.map((p, i) =>
      ({ id: nyttId(), lag1: p.a, lag2: p.b, p1: null, p2: null, bana: banor[i], grupp: p.grupp })) });
  }
  return omgangar;
}

// Räknar vinster och klotskillnad för några lag, bara i deras egna möten
function minitabell(idn, matcher) {
  const rad = {};
  idn.forEach(id => { rad[id] = { id, spelade: 0, vinster: 0, plus: 0, minus: 0, diff: 0 }; });
  matcher.forEach(m => {
    if (!arKlar(m) || !rad[m.lag1] || !rad[m.lag2]) return;
    [[m.lag1, m.p1, m.p2], [m.lag2, m.p2, m.p1]].forEach(([id, for_, mot]) => {
      const r = rad[id];
      r.spelade++; r.plus += for_; r.minus += mot; r.diff += for_ - mot;
      if (for_ > mot) r.vinster++;
    });
  });
  return rad;
}

// Ordnar lag som är lika: först efter tabellen, sedan inbördes möten, sist lott
function ordnaGrupp(idn, matcher, lott, lottade) {
  const rad = minitabell(idn, matcher);
  const jamfor = (a, b) => rad[b].vinster - rad[a].vinster || rad[b].diff - rad[a].diff;
  const sorterad = idn.slice().sort(jamfor);
  const delar = [];
  sorterad.forEach((id, i) => {
    if (i && jamfor(sorterad[i - 1], id) === 0) delar[delar.length - 1].push(id); else delar.push([id]);
  });
  return delar.flatMap(d => {
    if (d.length === 1) return d;
    // Gav tabellen ingen skillnad alls mellan lagen är de helt lika
    const bara = minitabell(d, matcher), f = bara[d[0]];
    const helt = d.every(id => bara[id].vinster === f.vinster && bara[id].diff === f.diff);
    if (helt) { d.forEach(id => lottade.add(id)); return d.sort((a, b) => lott[a] - lott[b]); }
    return ordnaGrupp(d, matcher, lott, lottade);
  });
}

function gruppStallning(tavling) {
  const lott = Object.fromEntries(tavling.lag.map(l => [l.id, l.lott]));
  const lagen = Object.fromEntries(tavling.lag.map(l => [l.id, l]));
  return tavling.grupper.map(g => {
    const matcher = tavling.omgangar.flatMap(o => o.matcher).filter(m => m.grupp === g.namn && !lagen[m.lag1].struket && !lagen[m.lag2].struket);
    const lottade = new Set(), rad = minitabell(g.lag, matcher);
    const ordning = ordnaGrupp(g.lag, matcher, lott, lottade);
    const alla = ordning.filter(id => !lagen[id].utgatt).concat(ordning.filter(id => lagen[id].utgatt));
    return { namn: g.namn, rader: alla.map((id, i) =>
      ({ ...rad[id], lag: lagen[id], grupp: g.namn, gruppplats: i + 1, plats: i + 1, lottad: lottade.has(id) })) };
  });
}

// Alla lag i den ordning de kvalar in till slutspel
function kvalordning(tavling) {
  if (arPool(tavling)) return pekarordning(tavling);
  if (tavling.form !== "grupp") return raknaStallning(tavling).filter(r => !r.lag.utgatt);
  const snitt = (r, f) => r.spelade ? r[f] / r.spelade : 0;   // snitt, eftersom grupper kan vara olika stora
  return gruppStallning(tavling).flatMap(g => g.rader).filter(r => !r.lag.utgatt).sort((a, b) =>
    a.gruppplats - b.gruppplats || snitt(b, "vinster") - snitt(a, "vinster")
    || snitt(b, "diff") - snitt(a, "diff") || a.lag.lott - b.lag.lott);
}

function maxOmgangar(t) { return t.form === "grupp" ? t.omgangar.length : t.form === "direkt" ? 1 : t.antalOmgangar; }
function grundspelKlart(t) {
  if (arPool(t)) return t.pooler.length > 0 && raknaPooler(t).every(p => p.placeringar.every(Boolean));
  return t.omgangar.length > 0 && t.omgangar.length >= maxOmgangar(t) && t.omgangar.every(omgangKlar);
}

/* ---------- Slutspel ---------- */

// Placerar in lagen så att 1:an möter det sist placerade laget och så vidare
function tradordning(storlek) {
  let o = [1];
  while (o.length < storlek) { const n = o.length * 2 + 1; o = o.flatMap(s => [s, n - s]); }
  return o;
}

const nyMatch = () => ({ id: nyttId(), p1: null, p2: null, bana: null });

// Friare seedning: 1:an och 2:an lottas om sina platser, 3:an och 4:an om sina, och så vidare.
// Lag byter bara med ett lag som har samma placering och lika många matcher framför sig.
function lottaPar(rader, storlek) {
  const ut = rader.slice(), fria = storlek - rader.length;   // de "fria" första lagen går direkt vidare
  for (let i = 0; i + 1 < ut.length; i += 2) {
    if (ut[i].gruppplats !== ut[i + 1].gruppplats || i + 1 === fria) continue;
    if (Math.random() < .5) [ut[i], ut[i + 1]] = [ut[i + 1], ut[i]];
  }
  return ut;
}

function skapaTavla(val, rader, friSeed) {
  let storlek = 2;
  while (storlek < rader.length) storlek *= 2;
  if (friSeed) rader = lottaPar(rader, storlek);
  const plats = tradordning(storlek).map(s => rader[s - 1] || null);

  // Efter gruppspel: håll isär lag från samma grupp så länge som möjligt.
  // Bara lag med samma placering i gruppen får byta plats med varandra.
  // Vid direktutslagning undviks möten mellan lag från samma klubb i första matchen.
  const samma = (x, y) => x.grupp === y.grupp || (x.extra && x.extra === y.grupp) || (y.extra && y.extra === x.grupp);
  if (rader[0].gruppplats || rader[0].klubb) {
    const sista = Math.log2(storlek) - 1;
    const kostnad = () => {
      let k = 0;
      for (let a = 0; a < storlek; a++) for (let b = a + 1; b < storlek; b++)
        if (plats[a] && plats[b] && plats[a].klubb) {
          if ((a ^ b) === 1 && plats[a].klubb.some(x => plats[b].klubb.includes(x))) k += 1;
        } else if (plats[a] && plats[b] && samma(plats[a], plats[b])) {
          const rond = Math.floor(Math.log2(a ^ b));
          if (rond < sista || rond === 0) k += 100 ** (sista - rond);
        }
      return k;
    };
    let nu = kostnad();
    for (let varv = 0; varv < 60 && nu > 0; varv++) {
      let bast = null;
      for (let a = 0; a < storlek; a++) for (let b = a + 1; b < storlek; b++) {
        const x = plats[a], y = plats[b];
        // De två högst placerade ligger kvar, så att de möts tidigast i finalen
        if (!x || !y || [x, y].some(z => z === rader[0] || z === rader[1]) || x.gruppplats !== y.gruppplats || !plats[a ^ 1] !== !plats[b ^ 1]) continue;
        plats[a] = y; plats[b] = x;
        const k = kostnad();
        plats[a] = x; plats[b] = y;
        if (k < nu && (!bast || k < bast.k)) bast = { a, b, k };
      }
      if (!bast) break;
      [plats[bast.a], plats[bast.b]] = [plats[bast.b], plats[bast.a]];
      nu = bast.k;
    }
  }
  const ronder = [];
  for (let n = storlek / 2; n >= 1; n /= 2) ronder.push(Array.from({ length: n }, nyMatch));
  return { id: nyttId(), namn: val.namn, platser: plats.map(p => p && p.lag.id), ronder,
    brons: val.brons && rader.length >= 4 ? nyMatch() : null };
}

function skapaSlutspel(tavling) {
  let start = 0, tavlor, ordning = [];
  if (tavling.form === "direkt") {
    // Vinnarna till A och förlorarna till B (om det ska finnas ett B-slutspel)
    const o = pekarordning(tavling), brons = i => !!(tavling.spVal[i] && tavling.spVal[i].brons);
    tavlor = [["A", o.vinnare], ["B", tavling.forlorareUt ? [] : o.forlorare]].filter(x => x[1].length > 1)
      .map(([namn, rader], i) => skapaTavla({ namn, brons: brons(i) }, rader, tavling.friSeed));
  } else {
    ordning = kvalordning(tavling);
    tavlor = tavling.spVal.map(v => {
      const t = skapaTavla(v, ordning.slice(start, start + v.antal), tavling.friSeed);
      start += v.antal;
      return t;
    });
  }
  if (!tavling.antalBanor) numreraBanor(tavling, tavlor);   // annars delas lediga banor ut efter hand
  return { underlag: ordning.slice(0, start).map(r => r.lag.id), tavlor };
}

// Banor delas ut omgång för omgång, över alla slutspel
function numreraBanor(tavling, tavlor) {
  for (let r = 0; r < Math.max(...tavlor.map(t => t.ronder.length)); r++) {
    let bana = tavling.forstaBana;
    tavlor.forEach(t => {
      (t.ronder[r] || []).forEach((m, i) => {
        if (r > 0 || (t.platser[2 * i] && t.platser[2 * i + 1])) m.bana = bana++;
      });
      if (t.brons && r === t.ronder.length - 1) t.brons.bana = bana++;
    });
  }
}

// Räknar ut vilka lag som möts i varje match, utifrån vinnarna i matcherna före
function raknaTavla(tavla, tavling) {
  const ut = [], los = skapaLosare(tavling);
  tavla.ronder.forEach((rond, r) => {
    ut.push(rond.map((m, i) => {
      const lag1 = r ? ut[r - 1][2 * i].vinnare : los(tavla.platser[2 * i]);
      const lag2 = r ? ut[r - 1][2 * i + 1].vinnare : los(tavla.platser[2 * i + 1]);
      return matchlage(m, lag1, lag2, r === 0 && (!tavla.platser[2 * i] || !tavla.platser[2 * i + 1]), r, i);
    }));
  });
  let brons = null;
  if (tavla.brons) {
    const semi = ut[ut.length - 2];
    brons = matchlage(tavla.brons, semi[0].forlorare, semi[1].forlorare, false, -1, 0);
  }
  return { ronder: ut, brons };
}

function matchlage(m, lag1, lag2, frilott, r, i) {
  let vinnare = null, forlorare = null;
  if (frilott) vinnare = lag1 || lag2;
  else if (lag1 === VAKANT || lag2 === VAKANT) { vinnare = lag1 === VAKANT ? lag2 : lag1; forlorare = VAKANT; frilott = true; }
  else if (lag1 && lag2 && arKlar(m)) [vinnare, forlorare] = m.p1 > m.p2 ? [lag1, lag2] : [lag2, lag1];
  return { m, lag1, lag2, frilott, vinnare, forlorare, r, i };
}

const harPoang = m => m.p1 !== null || m.p2 !== null;
const allaMatcher = tavla => tavla.ronder.flat().concat(tavla.brons || []);

// Senare matcher på vägen mot finalen som redan har ett resultat
function senareSpelade(tavla, r, i) {
  if (r < 0) return [];
  const ut = [], antal = tavla.ronder.length;
  for (let x = r + 1, y = i; x < antal; x++) {
    y = Math.floor(y / 2);
    if (harPoang(tavla.ronder[x][y])) ut.push(tavla.ronder[x][y]);
  }
  if (tavla.brons && r <= antal - 2 && harPoang(tavla.brons)) ut.push(tavla.brons);
  return ut;
}

function tomMatch(m) { m.p1 = null; m.p2 = null; delete m.godkand; delete m.wo; }

// Jämför dagens placeringar med dem som slutspelet lottades efter
function andratUnderlag(tavling) {
  if (!tavling.slutspel || harPekare(tavling) || !grundspelKlart(tavling)) return [];
  const ny = kvalordning(tavling).map(r => r.lag.id), gammal = tavling.slutspel.underlag;
  return gammal.map((id, i) => ({ plats: i, gammal: id, ny: ny[i] })).filter(x => x.ny && x.gammal !== x.ny);
}

// Byter lag i slutspelet enligt de nya placeringarna. Lämnar tillbaka
// de matcher som redan är spelade och som har fått ett nytt lag.
function bytUnderlag(tavling, andringar) {
  const byt = Object.fromEntries(andringar.map(a => [a.gammal, a.ny]));
  const berorda = [];
  tavling.slutspel.tavlor.forEach(tv => {
    tv.platser.forEach((id, p) => {
      if (!id || !byt[id]) return;
      tv.platser[p] = byt[id];
      const i = Math.floor(p / 2);
      if (harPoang(tv.ronder[0][i])) berorda.push(tv.ronder[0][i]);
      berorda.push(...senareSpelade(tv, 0, i));
    });
  });
  andringar.forEach(a => { tavling.slutspel.underlag[a.plats] = a.ny; });
  return [...new Set(berorda)];
}

function rondnamn(tavla, r) {
  if (r < 0) return "Match om tredje pris";
  const kvar = 2 ** (tavla.ronder.length - r);
  if (r === 0 && kvar > 2 && tavla.platser.includes(null)) return "Utjämningsmatcher";
  return { 2: "Final", 4: "Semifinal", 8: "Kvartsfinal", 16: "Åttondelsfinal", 32: "Sextondelsfinal" }[kvar] || `Omgång ${r + 1}`;
}

// Slutresultat: vinnaren först, delade platser för lag som åkte ut samtidigt
function slutresultat(tavla, tavling) {
  const { ronder, brons } = raknaTavla(tavla, tavling), n = ronder.length, ut = [];
  const final = ronder[n - 1][0];
  // Lag som stod över i omgång 1 och gått vidare till B-slutspelet placeras bara där
  const los = skapaLosare(tavling), tillB = new Set(tavling.form !== "direkt" ? [] : tavling.slutspel.tavlor.filter(x => x !== tavla)
    .flatMap(x => x.platser).filter(p => typeof p === "string" && p.startsWith("S:")).map(los));
  if (final.vinnare) ut.push(["1", final.vinnare], ["2", final.forlorare]);
  for (let r = n - 2; r >= 0; r--) {
    const fran = 2 ** (n - 1 - r) + 1;
    if (r === n - 2 && brons && brons.vinnare) { ut.push(["3", brons.vinnare], ["4", brons.forlorare]); continue; }
    const ute = ronder[r].map(m => m.forlorare).filter(x => x && x !== VAKANT && !tillB.has(x));
    const antal = ronder[r].filter(m => !m.frilott && !tillB.has(m.forlorare)).length;
    ute.forEach(id => ut.push([antal > 1 ? `${fran}–${fran + antal - 1}` : `${fran}`, id]));
  }
  return ut.filter(([, id]) => id && id !== VAKANT);
}
