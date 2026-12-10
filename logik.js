// Petanque Tävling – all räkning och lottning. Rör inte skärmen.
'use strict';

// ---------- CSV ----------

// Läser både moderna (UTF-8) och äldre Windows-filer, så att å ä ö blir rätt
function avkoda(buffert) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffert);
  } catch (e) {
    return new TextDecoder('windows-1252').decode(buffert);
  }
}

// Delar upp texten i rader och kolumner (semikolon, komma eller tabb)
function lasCsv(text) {
  const rader = text.replace(/^﻿/, '').split(/\r\n|\n|\r/);
  const forsta = rader.find(r => r.trim()) || '';
  const tecken = [';', '\t', ','].sort((a, b) => forsta.split(b).length - forsta.split(a).length)[0];
  return rader.filter(r => r.trim())
    .map(r => r.split(tecken).map(c => c.trim().replace(/^"(.*)"$/, '$1').trim()));
}

// Lagfil: fyra kolumner per spelare (förnamn, efternamn, licens, klubb).
// En eventuell nummerkolumn först går också bra. Kontaktuppgifter sparas aldrig.
function tolkaLag(rader) {
  const lag = [];
  for (const c of rader) {
    const spelare = [];
    const harNummer = /^\d+$/.test(c[0]);
    for (let i = harNummer ? 1 : 0; i + 3 < c.length && spelare.length < 3; i += 4) {
      if (!c[i] || !c[i + 1] || !/^\d*$/.test(c[i + 2])) break;
      spelare.push({ fornamn: c[i], efternamn: c[i + 1], licens: c[i + 2], klubb: c[i + 3].toUpperCase() });
    }
    if (spelare.length < 2) continue; // rubrikrad eller tom rad
    const klubbar = [...new Set(spelare.map(s => s.klubb))];
    lag.push({
      id: lag.length,
      nr: harNummer ? Number(c[0]) : lag.length + 1, // annars anmälningsordningen
      spelare,
      klubb: klubbar.length === 1 ? klubbar[0] : 'MXD',
      poang: 0
    });
  }
  return lag;
}

// Rankingfil: förnamn, efternamn, licens, klubb, poäng
function tolkaRanking(rader) {
  const ranking = {};
  for (const c of rader) {
    const poang = parseFloat(String(c[4] || '').replace(',', '.'));
    if (/^\d+$/.test(c[2] || '') && !isNaN(poang)) ranking[c[2]] = poang;
  }
  return ranking;
}

function lagPoang(lag, ranking) {
  return lag.spelare.reduce((summa, s) => summa + (ranking[s.licens] || 0), 0);
}

// ---------- Tabell ----------

// matcher: { a, b, sa, sb }. b === null betyder frirond (13–7)
function tabell(lag, omgangar) {
  const rad = new Map(lag.map(l => [l.id, {
    lag: l, vinster: 0, spelade: 0, gjorda: 0, inslappta: 0, motstand: [], frirond: false, bh: 0, fbh: 0
  }]));
  for (const omgang of omgangar) {
    for (const m of omgang) {
      const a = rad.get(m.a);
      if (m.b === null) {
        a.vinster++; a.spelade++; a.gjorda += 13; a.inslappta += 7; a.frirond = true;
        continue;
      }
      const b = rad.get(m.b);
      a.motstand.push(m.b); b.motstand.push(m.a);
      if (m.sa === null || m.sb === null) continue;
      a.spelade++; b.spelade++;
      a.gjorda += m.sa; a.inslappta += m.sb;
      b.gjorda += m.sb; b.inslappta += m.sa;
      if (m.sa > m.sb) a.vinster++; else b.vinster++;
    }
  }
  const lista = [...rad.values()];
  // Buchholz = motståndarnas vinster. Finbuchholz = motståndarnas Buchholz.
  for (const r of lista) r.bh = r.motstand.reduce((s, id) => s + rad.get(id).vinster, 0);
  for (const r of lista) r.fbh = r.motstand.reduce((s, id) => s + rad.get(id).bh, 0);
  return lista.sort((x, y) =>
    y.vinster - x.vinster || y.bh - x.bh || y.fbh - x.fbh ||
    (y.gjorda - y.inslappta) - (x.gjorda - x.inslappta) ||
    y.lag.poang - x.lag.poang || x.lag.nr - y.lag.nr);
}

// ---------- Lottning ----------

function sammaKlubb(a, b) {
  return a.klubb === b.klubb && a.klubb !== 'MXD' && a.klubb !== '';
}

// Parar ihop alla i listan. kandidater() ger tänkbara motståndare i önskad ordning.
// Går det i en återvändsgränd backar den och provar nästa.
function paraIhop(lista, kandidater) {
  let forsok = 0;
  function sok(kvar) {
    if (!kvar.length) return [];
    if (++forsok > 200000) return null;
    const forst = kvar[0];
    for (const mot of kandidater(forst, kvar.slice(1))) {
      const resten = sok(kvar.filter(x => x !== forst && x !== mot));
      if (resten) return [[forst, mot], ...resten];
    }
    return null;
  }
  return sok(lista);
}

function match(a, b) {
  return { a, b, sa: null, sb: null, bana: null };
}

// Omgång 1: seedat (övre halvan mot nedre) utan klubbmöten
function lottaForsta(lag) {
  const sorterade = [...lag].sort((a, b) => b.poang - a.poang || a.nr - b.nr);
  const fri = sorterade.length % 2 ? sorterade.pop() : null; // lägst seedad får frirond
  const halv = sorterade.length / 2;
  const plats = new Map(sorterade.map((l, i) => [l, i]));
  const ordning = (forst, ovriga) => [...ovriga].sort((x, y) =>
    Math.abs(plats.get(x) - plats.get(forst) - halv) - Math.abs(plats.get(y) - plats.get(forst) - halv));
  let par = paraIhop(sorterade, (f, o) => ordning(f, o).filter(x => !sammaKlubb(f, x)));
  const varning = par ? '' : 'Det gick inte att undvika alla klubbmöten.';
  if (!par) par = paraIhop(sorterade, ordning);
  const matcher = par.map(([a, b]) => match(a.id, b.id));
  if (fri) matcher.push(match(fri.id, null));
  return { matcher, varning };
}

// Omgång 2 och framåt: lag nära varandra i tabellen möts, inga returmöten
function lottaNasta(lag, omgangar) {
  const rader = tabell(lag, omgangar).filter(r => !r.lag.utgatt); // utgångna lag lottas inte in
  const motts = (a, b) => a.motstand.includes(b.lag.id);
  // Frirond: längst ned i tabellen bland dem som inte haft frirond
  let frilista = [null];
  if (rader.length % 2) {
    const nedifran = [...rader].reverse();
    frilista = [...nedifran.filter(r => !r.frirond), ...nedifran.filter(r => r.frirond)];
  }
  for (const tillatRetur of [false, true]) {
    for (const fri of frilista) {
      const par = paraIhop(rader.filter(r => r !== fri),
        (f, o) => tillatRetur ? o : o.filter(x => !motts(f, x)));
      if (!par) continue;
      const matcher = par.map(([a, b]) => match(a.lag.id, b.lag.id));
      if (fri) matcher.push(match(fri.lag.id, null));
      return { matcher, varning: tillatRetur ? 'Det gick inte att undvika returmöten.' : '' };
    }
  }
}

function blanda(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

// Lottar bannummer. Räcker inte banorna får matchen bana null (väntar)
function lottaBanor(matcher, antal) {
  const banor = blanda(Array.from({ length: antal }, (_, i) => i + 1));
  for (const m of matcher) if (m.b !== null) m.bana = banor.pop() || null;
}

// ---------- Slutspel ----------

// Seedningsordning i ett träd, t.ex. 8 lag: 1-8, 4-5, 2-7, 3-6
function seedOrdning(storlek) {
  let ordning = [1];
  while (ordning.length < storlek) {
    const summa = ordning.length * 2 + 1;
    ordning = ordning.flatMap(s => [s, summa - s]);
  }
  return ordning;
}

// idn = lagen i placeringsordning. De bästa står över om antalet inte går jämnt upp
function skapaCup(namn, idn) {
  let storlek = 2;
  while (storlek < idn.length) storlek *= 2;
  const platser = seedOrdning(storlek).map(s => s <= idn.length ? idn[s - 1] : -1); // -1 = ingen
  return { namn, platser, resultat: {}, banor: {} };
}

// Flyttar om lag så att lag från samma grupp hamnar på olika halvor av slutspelet (då kan de
// mötas först i finalen). Går inte det, möts de så sent som möjligt. Så få och så små flyttar
// som möjligt, och de högst seedade flyttas helst inte. Lag med friplats byter bara sinsemellan.
function cupUndvikGrupp(cup, gruppAv, baraForsta) {
  const p = cup.platser;
  const seed = seedOrdning(p.length); // vilken seedning varje plats hör till
  const rang = new Map();
  p.forEach((id, i) => { if (id >= 0) rang.set(id, seed[i]); });
  const ronder = Math.log2(p.length);
  const kostnad = () => {
    let k = 0;
    for (let i = 0; i < p.length; i++) {
      if (p[i] < 0) continue;
      k += Math.abs(seed[i] - rang.get(p[i])) / rang.get(p[i]) / 1000; // flytt från sin seedning
      for (let j = i + 1; j < p.length; j++) {
        if (p[j] < 0 || gruppAv(p[i]) !== gruppAv(p[j])) continue;
        const rond = 32 - Math.clz32(i ^ j); // ronden där de kan mötas, 1 = första
        if (baraForsta) k += rond === 1 ? 1 : 0;
        else k += 4 ** (ronder - rond) - 1; // finalmöte kostar inget, tidigare möten mer
      }
    }
    return k;
  };
  const friplats = i => p[i ^ 1] < 0;
  for (let varv = 0; varv < p.length * 2; varv++) {
    let basta = kostnad(), byte = null;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        if (p[i] < 0 || p[j] < 0 || friplats(i) !== friplats(j)) continue;
        [p[i], p[j]] = [p[j], p[i]];
        const k = kostnad();
        if (k < basta - 1e-9) { basta = k; byte = [i, j]; }
        [p[i], p[j]] = [p[j], p[i]];
      }
    }
    if (!byte) break;
    const [i, j] = byte;
    [p[i], p[j]] = [p[j], p[i]];
  }
  // Har ettan flyttats speglas hela trädet så att ettan står överst igen (samma möten som förut)
  const etta = [...rang.keys()].find(id => rang.get(id) === 1);
  const k = p.indexOf(etta);
  if (k > 0) cup.platser = p.map((_, i) => p[i ^ k]);
  return cup;
}

// Räknar fram hela trädet. a/b: lagets id, -1 = ingen, null = inte klart än
function cupTrad(cup) {
  const trad = [];
  let platser = cup.platser;
  for (let r = 0; platser.length > 1; r++) {
    const rond = [];
    const vidare = [];
    for (let i = 0; i < platser.length; i += 2) {
      const a = platser[i], b = platser[i + 1], nyckel = r + '-' + (i / 2);
      const res = cup.resultat[nyckel] || null;
      let vinnare = null;
      if (b === -1) vinnare = a;
      else if (a === -1) vinnare = b;
      else if (res && a !== null && b !== null) vinnare = res.sa > res.sb ? a : b;
      rond.push({ nyckel, a, b, res, bana: cup.banor[nyckel] || null, vinnare });
      vidare.push(vinnare);
    }
    trad.push(rond);
    platser = vidare;
  }
  return trad;
}

// Delar ut lediga banor till slutspelsmatcher som är klara att spelas
function cupBanor(cuper, antal) {
  const spelbara = cuper.flatMap(cup => cupTrad(cup).flat()
    .filter(m => m.a !== null && m.b !== null && m.a !== -1 && m.b !== -1 && !m.res)
    .map(m => ({ cup, m })));
  const upptagna = new Set(spelbara.map(x => x.m.bana).filter(Boolean));
  const lediga = blanda(Array.from({ length: antal }, (_, i) => i + 1).filter(b => !upptagna.has(b)));
  for (const { cup, m } of spelbara) {
    if (!m.bana && lediga.length) cup.banor[m.nyckel] = lediga.pop();
  }
}

// Slutplacering. ordnade = lagens id i tabellordning. Ger null om slutspelet inte är färdigspelat.
// Förlorare i samma rond delar placering (ingen match om tredje pris).
function slutresultat(cuper, ordnade) {
  const lista = [];
  const tabellplats = id => ordnade.indexOf(id);
  let fore = 0; // antal lag i tidigare slutspel
  for (const [k, cup] of cuper.entries()) {
    const trad = cupTrad(cup);
    const vinnare = trad[trad.length - 1][0].vinnare;
    if (vinnare === null) return null;
    let lag = [{ id: vinnare, plac: fore + 1, cup: cup.namn }];
    trad.forEach((rond, r) => {
      for (const m of rond) {
        if (m.a === -1 || m.b === -1) continue;
        const forlorare = m.vinnare === m.a ? m.b : m.a;
        lag.push({ id: forlorare, plac: fore + 2 ** (trad.length - 1 - r) + 1, cup: cup.namn });
      }
    });
    // Lag som gått vidare till en senare turnering (B) placeras där i stället
    const senare = new Set(cuper.slice(k + 1).flatMap(c => c.platser));
    lag = lag.filter(x => !senare.has(x.id));
    lag.sort((x, y) => x.plac - y.plac || tabellplats(x.id) - tabellplats(y.id));
    lista.push(...lag);
    fore += lag.length;
  }
  // Lag utanför slutspelen placeras efter tabellen
  const med = new Set(lista.map(x => x.id));
  ordnade.filter(id => !med.has(id)).forEach((id, i) => lista.push({ id, plac: fore + i + 1, cup: '' }));
  return lista;
}

// ---------- Poolspel ----------
// Fyra lag per pool. Omgång 1: två lottade matcher. Omgång 2: vinnarna möts (vinnaren till A) och
// förlorarna möts (förloraren till D). Omgång 3: förloraren i vinnarmatchen möter vinnaren i
// förlarmatchen (vinnaren till B, förloraren till C).
// Pool om tre: ett osynligt "spöklag" som alltid förlorar. Poolens bäst rankade lag får en poänglös
// vinst i omgång 1, förloraren i den riktiga matchen går vidare utan match i omgång 2.
// En pool om tre ger därför lag till A, B och C men inget till D.

// Hur många pooler och hur många av dem som har tre lag. Minst 6 lag krävs.
function poolIndelning(antalLag) {
  if (antalLag < 6) return null;
  const tre = (4 - antalLag % 4) % 4;
  return { pooler: (antalLag + tre) / 4, tre };
}

// Delar in lagen i pooler. Fyra rankingnivåer, ett lag från varje nivå i varje pool.
// Slumpar många gånger och tar indelningen med minst klubbkamrater i samma pool.
// Ger en lista med pooler, varje pool en lista med lagets id (bästa nivån först).
function skapaPooler(lag) {
  const ind = poolIndelning(lag.length);
  if (!ind) return null;
  const P = ind.pooler;
  const sorterade = [...lag].sort((a, b) => b.poang - a.poang || a.nr - b.nr);
  const nivaer = [0, 1, 2, 3].map(k => sorterade.slice(k * P, (k + 1) * P));
  let basta = null, bastaKost = Infinity;
  for (let forsok = 0; forsok < 3000 && bastaKost > 0; forsok++) {
    const pooler = Array.from({ length: P }, () => []);
    for (const niva of nivaer) {
      const ordning = blanda([...Array(P).keys()]);
      niva.forEach((l, i) => pooler[ordning[i]].push(l));
    }
    let kost = 0;
    for (const p of pooler) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (sammaKlubb(p[i], p[j])) kost++;
    if (kost < bastaKost) { bastaKost = kost; basta = pooler; }
  }
  return basta.map(p => p.map(l => l.id));
}

function poolMatch(pool, typ, a, b) {
  return { a, b, sa: null, sb: null, bana: null, pool, typ };
}

const vinnareAv = m => m.sa > m.sb ? m.a : m.b;
const forlorareAv = m => m.sa > m.sb ? m.b : m.a;

// Omgång 1. pooler = lagens id per pool, lag = alla lag (för klubbarna)
function poolForsta(pooler, lag) {
  const lagMedId = id => lag.find(l => l.id === id);
  const matcher = [];
  pooler.forEach((p, pi) => {
    if (p.length === 4) {
      // Tre möjliga uppdelningar. Slumpa bland de utan klubbkamrater, annars bland alla.
      const val = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
      const utanKlubb = val.filter(v => v.every(([x, y]) => !sammaKlubb(lagMedId(p[x]), lagMedId(p[y]))));
      const [m1, m2] = blanda(utanKlubb.length ? utanKlubb : val)[0];
      matcher.push(poolMatch(pi, 'start', p[m1[0]], p[m1[1]]), poolMatch(pi, 'start', p[m2[0]], p[m2[1]]));
    } else {
      // Pool om tre: det bäst rankade laget (först i listan) är fritt
      matcher.push(poolMatch(pi, 'fri', p[0], null), poolMatch(pi, 'start', p[1], p[2]));
    }
  });
  return matcher;
}

// Omgång 2 eller 3, när föregående omgång är färdigspelad
function poolNasta(omgangar) {
  const r = omgangar.length; // 1 eller 2 omgångar klara
  const poolNr = [...new Set(omgangar[0].map(m => m.pool))];
  const matcher = [];
  for (const pi of poolNr) {
    const m1 = omgangar[0].filter(m => m.pool === pi);
    const riktiga = m1.filter(m => m.b !== null);
    const fri = m1.find(m => m.b === null);
    const forlorare1 = riktiga.map(forlorareAv);
    if (r === 1) {
      const vinnare = riktiga.map(vinnareAv);
      if (fri) vinnare.push(fri.a); // det fria laget räknas som vinnare
      matcher.push(poolMatch(pi, 'vinn', vinnare[0], vinnare[1]));
      if (forlorare1.length === 2) matcher.push(poolMatch(pi, 'forl', forlorare1[0], forlorare1[1]));
    } else {
      const vm = omgangar[1].find(m => m.pool === pi && m.typ === 'vinn');
      const fm = omgangar[1].find(m => m.pool === pi && m.typ === 'forl');
      // I en pool om tre går förloraren från omgång 1 vidare utan match
      matcher.push(poolMatch(pi, 'sista', forlorareAv(vm), fm ? vinnareAv(fm) : forlorare1[0]));
    }
  }
  return matcher;
}

// Flyttar över resultat och bana från gamla matcher till nya (samma pool och matchtyp).
// Resultatet följer bara med om det är samma två lag.
function poolAterstall(nya, gamla) {
  for (const m of nya) {
    const g = gamla.find(x => x.pool === m.pool && x.typ === m.typ);
    if (!g) continue;
    m.bana = g.bana;
    if (g.a === m.a && g.b === m.b) { m.sa = g.sa; m.sb = g.sb; }
    else if (g.a === m.b && g.b === m.a) { m.sa = g.sb; m.sb = g.sa; }
  }
}

// När ett resultat i omgång r (0 = första) har rättats: bygger om de senare omgångarna.
// Ger de nya omgångarna och de gamla matcher vars resultat inte fick plats (sparas till senare).
function poolByggOm(omgangar, r) {
  const ut = omgangar.slice(0, r + 1);
  const sparade = [];
  for (let k = r + 1; k < omgangar.length; k++) {
    const kan = ut.length === k && ut[k - 1].every(m => m.b === null || (m.sa !== null && m.sb !== null));
    if (kan) {
      const ny = poolNasta(ut);
      poolAterstall(ny, omgangar[k]);
      ut.push(ny);
    } else sparade.push(...omgangar[k].filter(m => m.sa !== null));
  }
  return { omgangar: ut, sparade };
}

// Hur långt varje lag har kommit. Räknar med de resultat som finns hittills.
// Ger vilka som går till A–D, vinster/förluster per lag och vart varje lag har kommit.
// abc = true: ABC-system utan skiljematch (två vinster → A, en vinst → B, två förluster → C)
function poolUtfall(omgangar, abc) {
  const cuper = abc ? { A: [], B: [], C: [] } : { A: [], B: [], C: [], D: [] };
  const lage = new Map(), vinster = new Map(), forluster = new Map();
  const plus = (karta, id) => karta.set(id, (karta.get(id) || 0) + 1);
  for (const o of omgangar) for (const m of o) {
    if (m.b === null) { plus(vinster, m.a); continue; } // poänglös vinst
    if (m.sa === null || m.sb === null) continue;
    plus(vinster, vinnareAv(m)); plus(forluster, forlorareAv(m));
  }
  const hitta = (typ, pool) => (omgangar.flat().find(m => m.typ === typ && m.pool === pool));
  const klarM = m => m && m.sa !== null && m.sb !== null;
  const gar = (bokstav, id) => { cuper[bokstav].push(id); lage.set(id, bokstav); };
  const pooler = [...new Set((omgangar[0] || []).map(m => m.pool))];
  for (const pi of pooler) {
    const vm = hitta('vinn', pi), fm = hitta('forl', pi), sm = hitta('sista', pi);
    if (klarM(vm)) gar('A', vinnareAv(vm));
    if (abc) {
      if (klarM(vm)) gar('B', forlorareAv(vm));
      if (klarM(fm)) { gar('B', vinnareAv(fm)); gar('C', forlorareAv(fm)); }
      // Pool om tre: förloraren i första matchen "vinner" mot den lediga platsen
      const start = omgangar[0].find(m => m.pool === pi && m.typ === 'start');
      if (!fm && klarM(vm) && klarM(start)) gar('B', forlorareAv(start));
      continue;
    }
    if (klarM(fm)) gar('D', forlorareAv(fm));
    if (klarM(sm)) { gar('B', vinnareAv(sm)); gar('C', forlorareAv(sm)); }
  }
  return { cuper, lage, vinster, forluster };
}

// Slutspelen efter poolspelet. Lagen seedas efter ranking. Varje slutspel har högst ett lag
// per pool, så poolkamrater kan aldrig mötas. Slutspel med färre än två lag hoppas över.
function poolCuper(omgangar, lag, abc) {
  const u = poolUtfall(omgangar, abc);
  const poolAv = id => omgangar[0].find(m => m.a === id || m.b === id).pool;
  const poang = id => lag.find(l => l.id === id);
  return Object.entries(u.cuper)
    .map(([bokstav, ids]) => [bokstav, ids.filter(id => !poang(id).utgatt)])
    .filter(([, ids]) => ids.length >= 2).map(([bokstav, ids]) => {
    const ordnade = [...ids].sort((x, y) => poang(y).poang - poang(x).poang || poang(x).nr - poang(y).nr);
    // I ABC-systemet går två lag från samma pool till B: de lottas in på var sin halva
    return cupUndvikGrupp(skapaCup(bokstav + '-slutspel', ordnade), poolAv);
  });
}

// ---------- Gruppspel (alla möter alla) ----------

// Delar in lagen i valt antal grupper, jämnt fördelade (storleken skiljer högst ett lag).
// Rankingnivåer: varje rad om "antal" lag i rankingordning fördelas på olika grupper.
// Slumpar många gånger och tar indelningen med minst klubbkamrater i samma grupp.
function skapaGrupper(lag, antal) {
  if (!Number.isInteger(antal) || antal < 1 || antal * 2 > lag.length) return null;
  const sorterade = [...lag].sort((a, b) => b.poang - a.poang || a.nr - b.nr);
  const rader = [];
  for (let i = 0; i < sorterade.length; i += antal) rader.push(sorterade.slice(i, i + antal));
  let basta = null, bastaKost = Infinity;
  for (let forsok = 0; forsok < 3000 && bastaKost > 0; forsok++) {
    const grupper = Array.from({ length: antal }, () => []);
    for (const rad of rader) {
      const ordning = blanda([...Array(antal).keys()]);
      rad.forEach((l, i) => grupper[ordning[i]].push(l));
    }
    let kost = 0;
    for (const g of grupper) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (sammaKlubb(g[i], g[j])) kost++;
    if (kost < bastaKost) { bastaKost = kost; basta = grupper; }
  }
  return basta.map(g => g.map(l => l.id));
}

// Antal omgångar som krävs: jämn grupp n-1, udda grupp n (ett lag är över varje omgång)
const gruppOmgangar = grupper => Math.max(...grupper.map(g => g.length % 2 ? g.length : g.length - 1));

// Omgång r (0 = första) för alla grupper, enligt "cirkelmetoden". Lag som är över får ingen match.
function gruppRunda(grupper, r) {
  const matcher = [];
  grupper.forEach((g, gi) => {
    const lista = g.length % 2 ? [...g, null] : [...g];
    const m = lista.length;
    if (r >= m - 1) return; // mindre grupp, färdig
    const rest = lista.slice(1);
    const rot = [lista[0], ...rest.slice(r % (m - 1)), ...rest.slice(0, r % (m - 1))];
    for (let i = 0; i < m / 2; i++) {
      const x = rot[i], y = rot[m - 1 - i];
      if (x !== null && y !== null) matcher.push({ a: x, b: y, sa: null, sb: null, bana: null, pool: gi, typ: 'grupp' });
    }
  });
  return matcher;
}

// Delar en sorterad lista i klungor av lag som står helt lika
function klungor(lista, jamfor) {
  const ut = [];
  for (const r of lista) {
    const sista = ut[ut.length - 1];
    if (sista && jamfor(sista[0], r) === 0) sista.push(r); else ut.push([r]);
  }
  return ut;
}

// Inbördes möte (TB § 1.10): en ny liten tabell med bara de lika lagens matcher mot varandra,
// vinster och sedan klotskillnad. Upprepas för dem som fortfarande är lika. Sist avgör lotten.
function sarskilj(rader, matcher, lottAv) {
  if (rader.length < 2) return rader;
  const liten = new Map(rader.map(r => [r.id, { r, v: 0, diff: 0 }]));
  for (const m of matcher) {
    const x = liten.get(m.a), y = liten.get(m.b);
    if (!x || !y) continue; // matcher mot andra lag räknas bort
    x.diff += m.sa - m.sb; y.diff += m.sb - m.sa;
    if (m.sa > m.sb) x.v++; else y.v++;
  }
  const jamfor = (x, y) => y.v - x.v || y.diff - x.diff;
  const delar = klungor([...liten.values()].sort(jamfor), jamfor);
  if (delar.length === 1) { // går inte att skilja på spelet: lottdragning
    if (rader.every(r => r.spelade)) rader.forEach(r => { r.lottad = true; });
    return [...rader].sort((x, y) => lottAv(x.id) - lottAv(y.id));
  }
  return delar.flatMap(d => sarskilj(d.map(z => z.r), matcher, lottAv));
}

// Tabell per grupp enligt TB § 1.10: vunna matcher, total klotskillnad, inbördes möte, lottdragning.
// Ger en lista per grupp med { id, v, f, plus, minus, spelade, lottad }
function gruppTabeller(grupper, omgangar, lag) {
  const alla = omgangar.flat().filter(m => m.b !== null && m.sa !== null && m.sb !== null);
  const lottAv = id => { const x = lag.find(l => l.id === id); return x.lott ?? x.id; };
  return grupper.map((g, gi) => {
    const rad = new Map(g.map(id => [id, { id, v: 0, f: 0, plus: 0, minus: 0, spelade: 0, lottad: false }]));
    const gm = alla.filter(m => m.pool === gi);
    for (const m of gm) {
      const x = rad.get(m.a), y = rad.get(m.b);
      x.spelade++; y.spelade++;
      x.plus += m.sa; x.minus += m.sb; y.plus += m.sb; y.minus += m.sa;
      if (m.sa > m.sb) { x.v++; y.f++; } else { y.v++; x.f++; }
    }
    const jamfor = (x, y) => y.v - x.v || (y.plus - y.minus) - (x.plus - x.minus);
    return klungor([...rad.values()].sort(jamfor), jamfor).flatMap(k => sarskilj(k, gm, lottAv));
  });
}

// Alla lag i ordning efter gruppplacering (alla ettor först, sedan tvåor …).
// Mellan grupper av olika storlek jämförs vinstandel och poängskillnad per match.
function gruppOrdning(grupper, omgangar, lag) {
  const tab = gruppTabeller(grupper, omgangar, lag);
  const poang = id => lag.find(l => l.id === id).poang;
  const andel = r => r.spelade ? r.v / r.spelade : 0;
  const diff = r => r.spelade ? (r.plus - r.minus) / r.spelade : 0;
  const rader = tab.flatMap(t => t.map((r, plats) => ({ ...r, plats })));
  rader.sort((x, y) => x.plats - y.plats || andel(y) - andel(x) || diff(y) - diff(x) || poang(y.id) - poang(x.id) || x.id - y.id);
  return rader;
}

// ---------- Direktutslagning ----------

// Ett utslagningsträd seedat efter ranking, där klubbkamrater inte möts i första ronden
function utslagning(namn, idn, lag) {
  const lagMedId = id => lag.find(l => l.id === id);
  const klubb = id => { const k = lagMedId(id).klubb; return k && k !== 'MXD' ? k : 'ensam' + id; };
  const ordnade = [...idn].sort((x, y) => lagMedId(y).poang - lagMedId(x).poang || lagMedId(x).nr - lagMedId(y).nr);
  return cupUndvikGrupp(skapaCup(namn, ordnade), klubb, true);
}

// Lagen till B-turneringen: de som förlorade sin första match i A (även lag som stod över
// första ronden). Så får alla lag minst två matcher. Ger null tills alla de matcherna är spelade
function forstaForlorare(cup) {
  const trad = cupTrad(cup);
  const stodOver = new Set();
  const ut = [];
  for (const m of trad[0]) {
    if (m.a === -1 || m.b === -1) { stodOver.add(m.a === -1 ? m.b : m.a); continue; }
    if (m.vinnare === null) return null;
    ut.push(m.vinnare === m.a ? m.b : m.a);
  }
  for (const m of trad[1] || []) {
    if (!stodOver.has(m.a) && !stodOver.has(m.b)) continue;
    if (m.vinnare === null) return null;
    const forlorare = m.vinnare === m.a ? m.b : m.a;
    if (stodOver.has(forlorare)) ut.push(forlorare);
  }
  return ut;
}

// ---------- Lag som utgår ----------

// Walkover (13–7) i ospelade matcher där ett lag har utgått. utgatt = Set med lagens id.
// Har båda utgått räknas det första som vinnare, så att omgången ändå kan bli klar.
function walkover(matcher, utgatt) {
  for (const m of matcher) {
    if (m.b === null || m.sa !== null || (!utgatt.has(m.a) && !utgatt.has(m.b))) continue;
    const aVinner = !utgatt.has(m.a) || utgatt.has(m.b);
    m.sa = aVinner ? 13 : 7;
    m.sb = aVinner ? 7 : 13;
    m.bana = null;
    m.wo = true;
  }
}

// Samma sak i slutspelen. Upprepas, eftersom en walkover kan göra nästa match klar
function cupWalkover(cuper, utgatt) {
  for (const cup of cuper) {
    let andrat = true;
    while (andrat) {
      andrat = false;
      for (const m of cupTrad(cup).flat()) {
        if (m.res || m.a === null || m.b === null || m.a < 0 || m.b < 0 || (!utgatt.has(m.a) && !utgatt.has(m.b))) continue;
        const aVinner = !utgatt.has(m.a) || utgatt.has(m.b);
        cup.resultat[m.nyckel] = { sa: aVinner ? 13 : 7, sb: aVinner ? 7 : 13, wo: true };
        andrat = true;
      }
    }
  }
}

// Så att logiken kan provköras utanför webbläsaren
if (typeof module !== 'undefined') {
  module.exports = { avkoda, lasCsv, tolkaLag, tolkaRanking, lagPoang, tabell, sammaKlubb,
    lottaForsta, lottaNasta, lottaBanor, skapaCup, cupTrad, cupBanor, seedOrdning, slutresultat,
    poolIndelning, skapaPooler, poolForsta, poolNasta, poolUtfall, poolCuper, poolAterstall, poolByggOm,
    utslagning, forstaForlorare, walkover, cupWalkover, cupUndvikGrupp, skapaGrupper, gruppOmgangar, gruppRunda, gruppTabeller, gruppOrdning };
}
