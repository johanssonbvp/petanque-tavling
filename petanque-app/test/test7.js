// Provar det som togs från det gamla programmet: lag som bryter, walkover och lediga banor
const L = require("./test-lib.js"), assert = require("assert");
const slump = n => Math.floor(Math.random() * n);
const mk = (n, form, mer = {}) => ({ form, forstaBana: 1, perBana: 1, banorPerPool: 1, antalBanor: 0, undvikKlubb: true, antalOmgangar: 5, vakantRegel: "lagst", omgangar: [], grupper: [], pooler: [], spVal: [], slutspel: null,
  lag: Array.from({ length: n }, (_, i) => ({ id: "L" + i, namn: "L" + i, spelare: [{ namn: "A B", licens: "" + i, klubb: "K" + i % 8 }], lott: Math.random(), seedad: 0 })), ...mer });
const resultat = m => { const f = slump(13), v = Math.random() < .5; m.p1 = v ? 13 : f; m.p2 = v ? f : 13; delete m.wo; };
const efter = t => { L.raknaWalkover(t); L.delaLedigaBanor(t); };
const spelbara = t => L.allaSpelmatcher(t).filter(l => L.riktigtLag(l.lag1) && L.riktigtLag(l.lag2) && !L.arKlar(l.m));

// 1. Schweizer och Monrad: avhopp mitt i, strukna eller kvarräknade resultat
for (let q = 0; q < 600; q++) {
  const t = mk(6 + slump(20), q % 2 ? "swiss" : "monrad");
  for (let r = 0; r < 5; r++) {
    const { omgang } = L.lottaOmgang(t); t.omgangar.push(omgang);
    assert(omgang.matcher.every(m => !t.lag.find(l => l.id === m.lag1).utgatt));
    const spelas = omgang.matcher.filter(m => m.lag2); spelas.slice(0, slump(spelas.length)).forEach(resultat);
    if (r === 2) {
      const ut = t.lag[slump(t.lag.length)], fore = L.raknaStallning(t);
      ut.utgatt = true; if (q % 4 < 2) ut.struket = true;
      efter(t);
      const nu = omgang.matcher.find(m => m.lag1 === ut.id || m.lag2 === ut.id);
      if (nu.wo) { const mot = nu.lag1 === ut.id ? nu.lag2 : nu.lag1, x = L.raknaStallning(t).find(z => z.lag.id === mot), y = fore.find(z => z.lag.id === mot);
        // Motståndaren får sin vinst, men tappar ändå tidigare strukna möten med laget
        assert.strictEqual(x.vinster, y.vinster + 1); }
      if (ut.struket) L.raknaStallning(t).forEach(z => assert(!z.mott.includes(ut.id)));
      // Återinförs laget ska allt bli som förut
      const s1 = JSON.stringify(omgang.matcher.map(m => [m.p1, m.p2])); const s = ut.struket; ut.utgatt = false; delete ut.struket; L.raknaWalkover(t);
      assert(omgang.matcher.every(m => !m.wo)); ut.utgatt = true; if (s) ut.struket = true; L.raknaWalkover(t);
      assert.strictEqual(s1, JSON.stringify(omgang.matcher.map(m => [m.p1, m.p2])));
    }
    omgang.matcher.filter(m => !L.arKlar(m)).forEach(resultat);
  }
  const st = L.raknaStallning(t); assert(st.at(-1).lag.utgatt); assert.strictEqual(st.length, t.lag.length);
}
console.log("avhopp i monrad och schweizer ok");

// 2. Gruppspel: strukna resultat ger alla i gruppen lika många matcher
for (let q = 0; q < 400; q++) {
  const t = mk(8 + slump(12), "grupp"); t.grupper = L.lottaGrupper(t, 2); t.omgangar = L.gruppschema(t, t.grupper);
  t.omgangar.flatMap(o => o.matcher).forEach(m => { if (Math.random() < .5) resultat(m); });
  const ut = t.lag[slump(t.lag.length)]; ut.utgatt = ut.struket = true; efter(t);
  t.omgangar.flatMap(o => o.matcher).filter(m => !L.arKlar(m)).forEach(resultat);
  assert(L.grundspelKlart(t));
  L.gruppStallning(t).forEach(g => { const r = g.rader.filter(x => !x.lag.utgatt); assert.strictEqual(new Set(r.map(x => x.spelade)).size, 1); });
  assert(!L.kvalordning(t).some(r => r.lag.utgatt));
}
console.log("avhopp i gruppspel ok");

// 3. Pool och direkt: avhopp när som helst, tävlingen går alltid att slutföra, och banorna krockar aldrig
let vantat = 0;
for (let q = 0; q < 1200; q++) {
  const form = ["pool", "cirkel", "mayo", "direkt"][q % 4], t = mk(5 + slump(30), form, { antalBanor: q % 3 ? 1 + slump(8) : 0 });
  if (form === "direkt") { t.omgangar = [L.lottaOmgang(t).omgang]; } else {
    t.pooler = L.lottaPooler(t, Math.max(2, Math.ceil(t.lag.length / 4))); const a = Math.floor(t.lag.length / 2); t.spVal = [{ namn: "A", antal: a, brons: q % 2 }, { namn: "B", antal: t.lag.length - a }]; }
  L.numrera(t); t.slutspel = L.skapaSlutspel(t); efter(t);
  for (let v = 0; v < 400; v++) {
    const s = spelbara(t), utom = s.filter(l => !l.pool);
    if (!s.length) break;
    if (t.antalBanor) {
      const b = utom.filter(l => l.m.bana).map(l => l.m.bana);
      assert.strictEqual(new Set(b).size, b.length, "samma bana två gånger"); assert(b.every(x => x >= 1 && x <= t.antalBanor));
      if (utom.some(l => !l.m.bana)) vantat++;
      const kan = s.filter(l => l.pool || l.m.bana); assert(kan.length, "ingen match har bana");
      resultat(kan[slump(kan.length)].m);
    } else resultat(s[slump(s.length)].m);
    if (Math.random() < .05) { const ut = t.lag.filter(l => !l.utgatt); if (ut.length > 3) ut[slump(ut.length)].utgatt = true; }
    efter(t);
  }
  assert.strictEqual(spelbara(t).length, 0);
  t.slutspel.tavlor.forEach(tv => { assert(L.raknaTavla(tv, t).ronder.at(-1)[0].vinnare); const R = L.slutresultat(tv, t); assert.strictEqual(new Set(R.map(x => x[1])).size, R.length); });
  const alla = t.slutspel.tavlor.flatMap(tv => L.slutresultat(tv, t).map(x => x[1])); assert.strictEqual(new Set(alla).size, alla.length, form); assert.strictEqual(alla.length, t.lag.length, form + " " + t.lag.length);
}
console.log("avhopp och lediga banor i pool och direktutslagning ok, väntan på bana:", vantat);

// 4. Monrad med för få banor, och ändrat antal banor efteråt
for (let q = 0; q < 300; q++) {
  const t = mk(12 + slump(20), "monrad", { antalBanor: 3 + slump(5), perBana: 1 + q % 2 }); t.omgangar.push(L.lottaOmgang(t).omgang); L.delaLedigaBanor(t);
  const m = t.omgangar[0].matcher.filter(x => x.lag2);
  while (m.some(x => !L.arKlar(x))) {
    const pa = m.filter(x => !L.arKlar(x) && x.bana), b = pa.map(x => String(x.bana)); assert.strictEqual(new Set(b).size, b.length);
    assert.strictEqual(pa.length, Math.min(t.antalBanor * t.perBana, m.filter(x => !L.arKlar(x)).length));
    resultat(pa[slump(pa.length)]); L.delaLedigaBanor(t);
  }
  const u = mk(16, "monrad", { antalBanor: 4 }); u.omgangar.push(L.lottaOmgang(u).omgang); u.antalBanor = 0; L.nyttAntalBanor(u);
  assert.strictEqual(new Set(u.omgangar[0].matcher.map(x => x.bana)).size, 8);
}
console.log("allt ok");
