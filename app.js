// Petanque Tävling – det som syns på skärmen och sparandet
'use strict';

const NYCKEL = 'swissbucholz_v1';
const nyTavling = () => ({
  namn: '', lag: [], ranking: {}, antalOmgangar: 0, banor: 12,
  omgangar: [], varningar: [], cuper: [], datum: '', ledare: '', domare: '',
  spelform: 'schweizer', pooler: [], antalGrupper: 4, sparadeResultat: [] // 'schweizer', 'pool', 'grupp' eller 'cup'
});

// Allt sparas i webbläsaren, så att inget försvinner om du stänger sidan
let T = nyTavling();
try { T = Object.assign(nyTavling(), JSON.parse(localStorage.getItem(NYCKEL))); } catch (e) { /* börja om */ }
let flik = 'start';
let visadOmgang = Math.max(0, T.omgangar.length - 1);
let cupText = '';
let rattar = -1; // omgången som rättas just nu (-1 = ingen)
let lista = 'anmalan'; // vald lista på fliken Listor
let redigering = null; // laget som skrivs in eller ändras just nu

// I Mac-appen finns ptApp (se electron/preload.js). I vanlig webbläsare finns den inte.
const iApp = typeof window.ptApp !== 'undefined';

// Namn på listorna (används på fliken Listor och i utskriftens filnamn)
const LISTNAMN = [['anmalan', 'Lagen i anmälningsordning'], ['lagranking', 'Lagen efter ranking'], ['spelare', 'Spelarna efter ranking'], ['slut', 'Slutresultat'], ['sbf', 'Rapport till SBF']];

// Utskriftens titel blir filnamnet när man väljer "Spara som PDF": del + tävlingens namn
function utskriftsTitel() {
  const del = { start: 'Lag', listor: (LISTNAMN.find(l => l[0] === lista) || [])[1], omgangar: `Omgång ${visadOmgang + 1}`, tabell: harGrupper() ? GRUPPNAMN() : 'Tabell', slutspel: 'Slutspel' }[flik];
  return `${del} - ${T.namn || 'Tävling'}`.replace(/[\\/:*?"<>|]/g, '-');
}

// Utskrift. I Mac-appen styr appen pappersriktningen (slutspelsträdet ska ligga ner)
function skrivUt(liggande, titel) {
  document.title = titel || utskriftsTitel();
  if (iApp) ptApp.skriv(!!liggande); else window.print();
}

// Anropas när utskriften är klar eller avbruten: tillbaka till vanlig visning
function efterUtskrift() {
  document.body.classList.remove('tavelutskrift', 'encup');
  document.querySelectorAll('.valdcup').forEach(e => e.classList.remove('valdcup'));
  document.title = 'Petanque Tävling';
}

// Skriver ut ett enda slutspel (liggande, med rutor att fylla i)
function skrivTavlaCup(c) {
  document.body.classList.add('tavelutskrift', 'encup');
  document.querySelectorAll('.tavlatrad')[c].classList.add('valdcup');
  skrivUt(true, `${T.cuper[c].namn} - ${T.namn || 'Tävling'}`.replace(/[\\/:*?"<>|]/g, '-'));
}

function spara() {
  try { localStorage.setItem(NYCKEL, JSON.stringify(T)); }
  catch (e) { alert('Kunde inte spara. Ladda ner en säkerhetskopia!'); }
  if (iApp) ptApp.autospara(JSON.stringify(T)); // håller den sparade tävlingsfilen aktuell
}

const $ = id => document.getElementById(id);
// Namn från filer måste alltid "avväpnas" innan de visas
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lagMed = id => T.lag.find(l => l.id === id);
const lagNamn = l => esc(l.spelare.map(s => s.efternamn).join(' / '));
const lagText = id => { const l = lagMed(id); return `${lagNamn(l)} <span class="liten">(${esc(l.klubb)})${l.utgatt ? ' utgått' : ''}</span>`; };
const utgangna = () => new Set(T.lag.filter(l => l.utgatt).map(l => l.id));
const aktivaLag = () => T.lag.filter(l => !l.utgatt);
const klar = o => o.every(m => m.b === null || (m.sa !== null && m.sb !== null));
const grundspelKlart = () => T.omgangar.length === T.antalOmgangar && T.omgangar.every(klar);
const harCupresultat = () => T.cuper.some(c => Object.values(c.resultat).some(r => !r.wo)); // walkover räknas inte som spelat
const arCup = () => T.spelform === 'cup'; // direktutslagning
const arPool = () => T.spelform === 'pool';
const startad = () => T.omgangar.length > 0 || (arCup() && T.cuper.length > 0);
const arGrupp = () => T.spelform === 'grupp';
const harGrupper = () => arPool() || arGrupp(); // båda delar upp lagen i grupper (T.pooler)
const GRUPPNAMN = () => arGrupp() ? 'Grupper' : 'Pooler';
// Antal omgångar i gruppspel: största gruppen avgör (jämn storlek n-1, udda n)
const gruppRonder = () => { const s = Math.ceil(T.lag.length / Math.max(1, T.antalGrupper)); return s % 2 ? s : s - 1; };
const POOLTYP = { start: 'Match 1', vinn: 'Vinnarmatch', forl: 'Förlorarmatch', sista: 'Avgörande match', fri: 'Fri', grupp: 'Gruppspel' };
// Förslag på antal omgångar: poolspel har alltid tre, schweizer räknas ut efter antal lag
const foreslagOmgangar = () => arCup() ? 0 : arPool() ? 3 : arGrupp() ? (T.lag.length >= 2 ? gruppRonder() : 0) : (T.lag.length > 1 ? Math.ceil(Math.log2(T.lag.length)) : 0);

// ---------- Filer ----------

function valjFil(typ, gor) {
  const f = $('filval');
  f.value = '';
  f.accept = typ;
  f.onchange = async () => { if (f.files[0]) gor(await f.files[0].arrayBuffer(), f.files[0].name); };
  f.click();
}

function raknaPoang() {
  for (const l of T.lag) l.poang = lagPoang(l, T.ranking);
}

function lasInLag() {
  valjFil('.csv,.txt', (buffert, filnamn) => {
    const lag = tolkaLag(lasCsv(avkoda(buffert)));
    if (lag.length < 2) return alert('Hittade inga lag i filen.');
    if (T.lag.length && !confirm(`Ersätta de ${T.lag.length} lag som redan finns med de ${lag.length} i filen? Ändringar du gjort för hand försvinner.`)) return;
    T.lag = lag;
    if (!T.namn) T.namn = filnamn.replace(/\.(csv|txt)$/i, '');
    T.antalOmgangar = foreslagOmgangar(); // förslag
    raknaPoang();
    spara(); rita();
  });
}

function lasInRanking() {
  valjFil('.csv,.txt', buffert => {
    const ranking = tolkaRanking(lasCsv(avkoda(buffert)));
    if (!Object.keys(ranking).length) return alert('Hittade ingen ranking i filen.');
    T.ranking = ranking;
    raknaPoang();
    spara(); rita();
  });
}

function sparaKopia() {
  if (iApp) { ptApp.sparaSom((T.namn || 'tavling').replace(/[\\/:*?"<>|]/g, '-'), JSON.stringify(T)); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(T)], { type: 'application/json' }));
  a.download = (T.namn || 'tavling').replace(/[\\/:*?"<>|]/g, '-') + ' ' + new Date().toLocaleString('sv-SE').replace(/:/g, '.') + '.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

function oppnaKopia() {
  if (iApp) { ptApp.oppna().then(text => { if (text !== null) laddaKopia(text); }); return; }
  valjFil('.json', buffert => laddaKopia(avkoda(buffert)));
}

function laddaKopia(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { /* visas nedan */ }
  if (!data || !Array.isArray(data.lag)) { if (iApp) ptApp.glomFil(); return alert('Det är ingen sparad tävling från Petanque Tävling.'); }
  if (T.lag.length && !confirm('Ersätta den nuvarande tävlingen med den sparade?')) { if (iApp) ptApp.glomFil(); return; }
  T = Object.assign(nyTavling(), data);
  visadOmgang = Math.max(0, T.omgangar.length - 1);
  rattar = -1;
  spara(); rita();
}

function rensa() {
  if (!confirm('Radera hela tävlingen? Spara en kopia först om du vill ha kvar den.')) return;
  T = nyTavling(); visadOmgang = 0; flik = 'start';
  if (iApp) ptApp.nyttDokument(); // släpp kopplingen till den sparade filen
  spara(); rita();
}

// ---------- Handlingar ----------

function lotta() {
  if (arCup()) return lottaUtslagning();
  if (T.omgangar.length >= T.antalOmgangar) return;
  let ut;
  if (arGrupp()) {
    if (!T.omgangar.length) {
      T.pooler = skapaGrupper(T.lag, T.antalGrupper);
      if (!T.pooler) return alert('Varje grupp måste ha minst 2 lag. Välj färre grupper.');
      T.antalOmgangar = gruppOmgangar(T.pooler);
      for (const x of T.lag) x.lott = Math.random(); // lottnummer, används bara om allt annat är lika
    }
    ut = { matcher: gruppRunda(T.pooler, T.omgangar.length), varning: '' };
  } else if (arPool()) {
    if (!T.omgangar.length) {
      if (!poolIndelning(T.lag.length)) return alert('Poolspel spelas med 16, 32 eller 64 lag. Välj Gruppspel eller Schweizer för andra antal.');
      T.pooler = skapaPooler(T.lag);
      ut = { matcher: poolForsta(T.pooler, T.lag), varning: '' };
    } else ut = { matcher: poolNasta(T.omgangar), varning: '' };
  } else ut = T.omgangar.length ? lottaNasta(T.lag, T.omgangar) : lottaForsta(T.lag);
  const { matcher, varning } = ut;
  lottaBanor(matcher, T.banor);
  // Efter en rättning i poolspel: matcher som blev likadana får tillbaka sitt resultat
  if (arPool()) for (const m of matcher) {
    const g = T.sparadeResultat.find(x => x.pool === m.pool && x.typ === m.typ && ((x.a === m.a && x.b === m.b) || (x.a === m.b && x.b === m.a)));
    if (g) { m.sa = g.a === m.a ? g.sa : g.sb; m.sb = g.a === m.a ? g.sb : g.sa; }
  }
  walkover(matcher, utgangna());
  T.omgangar.push(matcher);
  T.varningar.push(varning);
  visadOmgang = T.omgangar.length - 1;
  flik = 'omgangar';
  spara(); rita();
}

// Direktutslagning har ingen grundserie, lottningen är själva slutspelet
function lottaUtslagning() {
  if (T.cuper.length) return;
  if (T.lag.length < 4) return alert('Direktutslagning kräver minst 4 lag.');
  T.cuper = [utslagning('A-slutspel', T.lag.map(l => l.id), T.lag)];
  cupBanor(T.cuper, T.banor);
  flik = 'slutspel';
  spara(); rita();
}

// Skapar B-turneringen när alla lag har spelat sin första match, och gör om den om A rättas
function uppdateraB() {
  if (!arCup() || !T.cuper.length) return;
  const forlorare = forstaForlorare(T.cuper[0]);
  const ids = forlorare && forlorare.filter(id => !lagMed(id).utgatt);
  const b = T.cuper[1];
  if (ids && b) {
    const nu = b.platser.filter(p => p !== -1);
    if (nu.length === ids.length && ids.every(id => nu.includes(id))) return;
    // Ett lag som utgår efter att B skapats får walkover i stället för att B lottas om
    if (nu.every(id => forlorare.includes(id)) && nu.some(id => lagMed(id).utgatt)) return;
  }
  if (b && Object.values(b.resultat).some(r => !r.wo)) alert('Ett resultat i A har ändrats så att andra lag ska till B. B-turneringen görs om och dess resultat tas bort.');
  T.cuper = ids && ids.length >= 2 ? [T.cuper[0], utslagning('B-slutspel', ids, T.lag)] : [T.cuper[0]];
}

// Lottar om den senaste omgången i Schweizer, t.ex. efter att ett tidigare resultat rättats
function lottaOm() {
  if (!confirm(`Lotta om omgång ${T.omgangar.length}? Den nuvarande lottningen ersätts.`)) return;
  T.omgangar.pop(); T.varningar.pop(); T.cuper = [];
  lotta();
}

function angraLottning() {
  if (!confirm('Ta bort den senaste lottningen och dess resultat?')) return;
  T.omgangar.pop(); T.varningar.pop(); T.cuper = [];
  if (!T.omgangar.length) { T.pooler = []; T.sparadeResultat = []; }
  visadOmgang = Math.max(0, T.omgangar.length - 1);
  spara(); rita();
}

// Läser två resultatrutor. Ger null om de är tomma eller felaktiga
function lasResultat(a, b) {
  if (a === '' || b === '') return null;
  const sa = Number(a), sb = Number(b);
  if (!Number.isInteger(sa) || !Number.isInteger(sb) || sa < 0 || sb < 0) { alert('Skriv hela tal, 0 eller högre.'); return null; }
  if (sa === sb) { alert('En match kan inte sluta oavgjort.'); return null; }
  return { sa, sb };
}

// Rättar ett resultat i en tidigare omgång
function rattaResultat(i) {
  const m = T.omgangar[visadOmgang][i];
  const a = $('a' + i).value, b = $('b' + i).value;
  if (a === '' || b === '') return; // en spelad omgång får inte bli tom, det gamla gäller tills båda är ifyllda
  const res = lasResultat(a, b);
  if (!res) return rita();
  if (res.sa === m.sa && res.sb === m.sb) return;
  const nyVinnare = (res.sa > res.sb) !== (m.sa > m.sb);
  if (arPool() && nyVinnare && !confirm('Vinnaren ändras. Senare matcher i den här poolen får nya lag, och deras resultat tas bort. Fortsätta?')) return rita();
  m.sa = res.sa; m.sb = res.sb;
  delete m.wo;
  T.cuper = []; // slutspelet skapas om
  if (arPool() && nyVinnare) {
    const ny = poolByggOm(T.omgangar, visadOmgang);
    const borttagna = T.omgangar.length - ny.omgangar.length;
    T.omgangar = ny.omgangar;
    for (const o of T.omgangar.slice(visadOmgang + 1)) walkover(o, utgangna());
    T.varningar.length = T.omgangar.length;
    T.sparadeResultat = ny.sparade;
    spara(); rita();
    if (borttagna) alert('Den sista omgången måste lottas igen när den nya matchen är spelad. Resultaten i de andra poolerna kommer tillbaka då.');
    return;
  }
  spara();
}

function sattResultat(i) {
  if (visadOmgang !== T.omgangar.length - 1) return rattaResultat(i);
  const m = T.omgangar[visadOmgang][i];
  const a = $('a' + i).value, b = $('b' + i).value;
  if (a === '' || b === '') { // vänta tills båda är ifyllda
    if (m.sa !== null) { m.sa = m.sb = null; delete m.wo; T.cuper = []; spara(); }
    return;
  }
  if (harCupresultat()) { alert('Slutspelet har börjat. Grundspelet kan inte ändras.'); return rita(); }
  const res = lasResultat(a, b);
  m.sa = res ? res.sa : null;
  m.sb = res ? res.sb : null;
  delete m.wo;
  T.cuper = []; // tabellen kan ha ändrats, slutspelet skapas om
  spara();
  ritaStatus();
}

function skapaSlutspel() {
  if (arPool()) { // slutspelen fylls av poolerna
    if (harCupresultat() && !confirm('Slutspelets resultat raderas. Fortsätta?')) return;
    T.cuper = poolCuper(T.omgangar, T.lag);
    cupBanor(T.cuper, T.banor);
    spara(); rita();
    return;
  }
  const antal = $('cupantal').value.split(/[,\s+]+/).filter(Boolean).map(Number);
  if (!antal.length || antal.some(n => !Number.isInteger(n) || n < 2)) return alert('Skriv antal lag per slutspel, till exempel 8, 8, 8. Minst 2 i varje.');
  const summa = antal.reduce((s, n) => s + n, 0);
  const kvar = aktivaLag().length;
  if (summa > kvar) return alert(`Det blir ${summa} lag, men tävlingen har bara ${kvar} lag kvar.`);
  if (summa < kvar && !confirm(`${kvar - summa} lag kommer inte med i något slutspel. Fortsätta?`)) return;
  if (harCupresultat() && !confirm('Slutspelets resultat raderas. Fortsätta?')) return;
  const ordnade = arGrupp() ? gruppOrdning(T.pooler, T.omgangar, T.lag).map(r => r.id) : tabell(T.lag, T.omgangar).map(r => r.lag.id);
  const med = ordnade.filter(id => !lagMed(id).utgatt);
  let start = 0;
  T.cuper = antal.map((n, i) => {
    const cup = skapaCup(String.fromCharCode(65 + i) + '-slutspel', med.slice(start, start + n));
    if (arGrupp()) cupUndvikGrupp(cup, id => T.pooler.findIndex(g => g.includes(id))); // gruppkamrater på olika halvor
    start += n;
    return cup;
  });
  cupBanor(T.cuper, T.banor);
  spara(); rita();
}

function sattCupResultat(c, nyckel) {
  const cup = T.cuper[c];
  const a = $(`c${c}-${nyckel}-a`).value, b = $(`c${c}-${nyckel}-b`).value;
  if (a === '' && b === '') delete cup.resultat[nyckel];
  else if (a === '' || b === '') return;
  else {
    const res = lasResultat(a, b);
    if (!res) return rita();
    cup.resultat[nyckel] = res;
  }
  cupWalkover(T.cuper, utgangna());
  uppdateraB();
  cupWalkover(T.cuper, utgangna());
  cupBanor(T.cuper, T.banor);
  spara(); rita();
}

// ---------- Lag som utgår ----------

function lagUtgar(id) {
  const l = lagMed(id);
  const namn = l.spelare.map(s => s.efternamn).join(' / ');
  if (!startad()) { // före lottningen tas laget bara bort
    if (!confirm(`Ta bort ${namn} ur tävlingen?`)) return;
    T.lag = T.lag.filter(x => x !== l);
    T.antalOmgangar = foreslagOmgangar();
  } else {
    const stryks = !arPool() && !arCup(); // i poolspel och utslagning avgör matcherna vägen vidare
    if (!confirm(`${namn} utgår. Lagets ospelade matcher blir walkover (13–7 till motståndaren) och laget lottas inte in igen.${stryks ? ' Lagets spelade resultat stryks ur tabellen, även för dem som mötte laget.' : ''} Fortsätta?`)) return;
    l.utgatt = true;
    const sista = T.omgangar.length - 1;
    // En frirond för ett utgånget lag stryks i schweizer
    if (sista >= 0) {
      if (!harGrupper()) T.omgangar[sista] = T.omgangar[sista].filter(m => !(m.b === null && m.a === id));
      walkover(T.omgangar[sista], utgangna());
    }
    cupWalkover(T.cuper, utgangna());
    uppdateraB();
    cupWalkover(T.cuper, utgangna());
    cupBanor(T.cuper, T.banor);
  }
  spara(); rita();
}

// Ångrar ett avhopp. Walkover i pågående omgång och slutspel tas bort igen
function lagAterin(id) {
  const l = lagMed(id);
  delete l.utgatt;
  const sista = T.omgangar[T.omgangar.length - 1] || [];
  if (!harCupresultat()) {
    const upptagna = new Set(sista.map(m => m.bana));
    for (const m of sista) {
      if (!m.wo || (m.a !== id && m.b !== id)) continue;
      m.sa = m.sb = null; delete m.wo;
      for (let bana = 1; bana <= T.banor && !m.bana; bana++) if (!upptagna.has(bana)) { m.bana = bana; upptagna.add(bana); }
    }
  }
  for (const cup of T.cuper) {
    for (const m of cupTrad(cup).flat()) {
      const [r, i] = m.nyckel.split('-').map(Number);
      const spelatEfter = cup.resultat[`${r + 1}-${Math.floor(i / 2)}`];
      if (m.res && m.res.wo && (m.a === id || m.b === id) && !spelatEfter) delete cup.resultat[m.nyckel];
    }
  }
  cupWalkover(T.cuper, utgangna());
  uppdateraB();
  cupWalkover(T.cuper, utgangna());
  cupBanor(T.cuper, T.banor);
  spara(); rita();
}

// ---------- Skriva in och ändra lag ----------

const tomSpelare = () => ({ fornamn: '', efternamn: '', licens: '', klubb: '' });

// id = null betyder ett nytt lag
function redigeraLag(id) {
  const spelare = id === null ? [] : lagMed(id).spelare.map(s => ({ ...s }));
  while (spelare.length < 3) spelare.push(tomSpelare());
  redigering = { id, spelare, tavling: T };
  rita();
  $('lagform').scrollIntoView({ block: 'center' });
  $('lagform').querySelector('input').focus();
}

function sparaLag() {
  const ifyllda = redigering.spelare
    .map(s => ({ fornamn: s.fornamn.trim(), efternamn: s.efternamn.trim(), licens: s.licens.trim(), klubb: s.klubb.trim().toUpperCase() }))
    .filter(s => s.fornamn || s.efternamn || s.licens || s.klubb);
  if (ifyllda.length < 2) return alert('Ett lag behöver minst två spelare.');
  if (ifyllda.some(s => !s.fornamn || !s.efternamn)) return alert('Varje spelare behöver både förnamn och efternamn.');
  if (ifyllda.some(s => !/^\d*$/.test(s.licens))) return alert('Licensnumret får bara innehålla siffror.');
  const nytt = redigering.id === null;
  const l = nytt ? { id: Math.max(-1, ...T.lag.map(x => x.id)) + 1, nr: Math.max(0, ...T.lag.map(x => x.nr)) + 1 } : lagMed(redigering.id);
  l.spelare = ifyllda;
  l.klubb = lagKlubb(ifyllda);
  l.poang = lagPoang(l, T.ranking);
  if (nytt) {
    T.lag.push(l);
    T.antalOmgangar = foreslagOmgangar();
  }
  redigering = null;
  spara(); rita();
  if (nytt) redigeraLag(null); // nästa lag kan skrivas in direkt
}

function lagFormular() {
  if (redigering && redigering.tavling !== T) redigering = null; // en annan tävling har öppnats
  if (redigering && redigering.id === null && startad()) redigering = null;
  if (!redigering) return '';
  const falt = [['fornamn', 'Förnamn'], ['efternamn', 'Efternamn'], ['licens', 'Licensnr'], ['klubb', 'Klubb']];
  return `<section class="dolj" id="lagform"><h2>${redigering.id === null ? 'Nytt lag' : 'Ändra lag ' + lagMed(redigering.id).nr}</h2>
    ${redigering.spelare.map((s, i) => `<p class="rad">${falt.map(([f, text]) =>
      `<label>${text} <input data-spelare="${i}" data-falt="${f}" size="${f === 'licens' || f === 'klubb' ? 8 : 14}" value="${esc(s[f])}"></label>`).join('')}</p>`).join('')}
    <p class="liten">Två eller tre spelare. Lämna den tredje raden tom för dubbel.</p>
    <p class="rad"><button class="huvud" data-gor="sparalag">Spara laget</button>
      <button data-gor="avbrytlag">${redigering.id === null ? 'Klar' : 'Avbryt'}</button></p></section>`;
}

// ---------- Råd på Lag-sidan ----------

// Gruppspel: olika stora grupper ger olika många matcher. Föreslår antal grupper som går jämnt upp
function gruppRad() {
  const n = T.lag.length, G = T.antalGrupper;
  if (!n) return '';
  if (n < 2 * G) return '<strong>Varje grupp behöver minst 2 lag, välj färre grupper.</strong>';
  const lik = n % G === 0;
  const stor = Math.ceil(n / G);
  let text = `${G} grupper med ${Math.floor(n / G)}${lik ? '' : '–' + stor} lag, ${gruppRonder()} omgångar.`;
  if (!lik) {
    const jamna = [];
    for (let g = 1; g <= n / 3; g++) if (n % g === 0 && n / g <= 8) jamna.push(g);
    jamna.sort((x, y) => Math.abs(x - G) - Math.abs(y - G));
    const forslag = jamna.slice(0, 3).sort((x, y) => x - y).map(g => `${g} grupper om ${n / g} lag`).join(', ');
    text += ` <strong>Grupperna blir olika stora, så lagen i de mindre grupperna spelar en match mindre.</strong> ` +
      (forslag ? `${n} lag går jämnt upp i till exempel ${forslag}.` : `${n} lag går inte att dela jämnt. Ändra antalet lag eller välj Schweizer.`);
  }
  return text;
}

// Direktutslagning: trädet har alltid 4, 8, 16, 32 … platser
function cupRad() {
  const n = T.lag.length;
  let text = 'Direktutslagning: seedat efter ranking. Förlorarna i första matchen spelar en B-turnering. Minst 4 lag.';
  if (n < 4) return text;
  let storlek = 4;
  while (storlek < n) storlek *= 2;
  if (storlek === n) return text + ` Med ${n} lag blir trädet fullt, utan friplatser.`;
  const spelare = 2 * (n - storlek / 2);
  text += ` Med ${n} lag byggs ett träd för ${storlek}. ${storlek - n} lag står över första ronden och bara ${spelare} lag spelar i den.`;
  if (spelare * 2 < n) text += ' <strong>De flesta lag får alltså friplats. Direktutslagning passar bäst med 8, 16 eller 32 lag, med andra antal kan Schweizer vara ett bättre val.</strong>';
  else text += ' Direktutslagning passar bäst med 8, 16 eller 32 lag.';
  return text;
}

// ---------- Vyer ----------

function vyStart() {
  const last = startad();
  const utan = T.lag.flatMap(l => l.spelare).filter(s => !(s.licens in T.ranking)).length;
  return `
  <section class="dolj">
    <h2>Tävlingen</h2>
    <p class="rad"><label>Namn <input id="namn" size="40" value="${esc(T.namn)}"></label>
      <label>Spelform <select id="spelform" ${last ? 'disabled' : ''}>
        ${[['schweizer', 'Schweizer'], ['pool', 'Poolspel'], ['grupp', 'Gruppspel'], ['cup', 'Direktutslagning']]
          .map(([v, text]) => `<option value="${v}" ${T.spelform === v ? 'selected' : ''}>${text}</option>`).join('')}</select></label>
      ${arGrupp() ? `<label>Grupper <input id="antalGrupper" class="litet" type="number" min="1" value="${T.antalGrupper}" ${last ? 'disabled' : ''}></label>` : ''}
      <label>Omgångar <input id="antalOmg" class="litet" type="number" min="1" value="${T.antalOmgangar || ''}" ${harGrupper() || arCup() ? 'disabled' : ''}></label>
      <label>Banor <input id="banor" class="litet" type="number" min="1" value="${T.banor}"></label></p>
    <p class="rad">
      <button data-gor="lag" ${last ? 'disabled' : ''}>Läs in lagfil (CSV)</button>
      <button data-gor="ranking" ${last ? 'disabled' : ''}>Läs in rankingfil (CSV)</button>
      <button data-gor="nyttlag" ${last ? 'disabled' : ''}>Lägg till lag</button>
      ${!last && T.lag.length > 1 && !(arPool() && !poolIndelning(T.lag.length)) && !(arGrupp() && T.lag.length < 2 * T.antalGrupper) && !(arCup() && T.lag.length < 4) ? `<button class="huvud" data-gor="lotta">${arCup() ? 'Lotta slutspelet' : 'Lotta omgång 1'}</button>` : ''}
    </p>
    ${arGrupp() ? `<p class="liten">Gruppspel: alla möter alla i gruppen. ${gruppRad()}</p>` : ''}
    ${arPool() ? `<p class="liten">Poolspel: fyra lag per pool, tre omgångar. Kräver 16, 32 eller 64 lag. ${T.lag.length && !poolIndelning(T.lag.length) ? `<strong>Nu är det ${T.lag.length} lag. Välj Gruppspel eller Schweizer, eller ändra antalet lag.</strong>` : T.lag.length ? `${poolIndelning(T.lag.length).pooler} pooler.` : ''}</p>` : ''}
    ${arCup() ? `<p class="liten">${cupRad()}</p>` : ''}
    <p class="rad"><button data-gor="kopia">Spara tävlingen</button>
      <button data-gor="oppna">Öppna sparad tävling</button>
      <button data-gor="rensa">Ny tävling</button></p>
  </section>
  ${lagFormular()}
  ${T.lag.length ? `<section>
    <h2>${T.lag.length} lag</h2>
    <p class="liten dolj">Kontrollera att namn och klubbar ser rätt ut.
      ${Object.keys(T.ranking).length ? `${utan} spelare saknas i rankingen och räknas som 0 poäng.` : 'Ingen rankingfil är inläst.'}</p>
    <table><tr><th>Nr</th><th>Spelare</th><th>Klubb</th><th class="tal">Ranking</th><th class="dolj"></th></tr>
    ${T.lag.map(l => `<tr><td>${l.nr}</td>
      <td>${l.spelare.map(s => esc(`${s.fornamn} ${s.efternamn}`) + (l.klubb === 'MXD' ? ` <span class="liten">(${esc(s.klubb)})</span>` : '')).join(', ')}</td>
      <td>${esc(l.klubb)}${l.utgatt ? ' <span class="liten">utgått</span>' : ''}</td><td class="tal">${l.poang}</td>
      <td class="dolj"><button data-gor="andralag" data-i="${l.id}">Ändra</button> <button data-gor="${l.utgatt ? 'aterin' : 'utga'}" data-i="${l.id}">${!last ? 'Ta bort' : l.utgatt ? 'Återinför' : 'Utgår'}</button></td></tr>`).join('')}
    </table></section>` : ''}`;
}

function vyOmgangar() {
  if (!T.omgangar.length) return '<section>Ingen omgång är lottad än.</section>';
  const o = T.omgangar[visadOmgang];
  const senaste = visadOmgang === T.omgangar.length - 1;
  const last = (!senaste && rattar !== visadOmgang) || harCupresultat(); // tidigare omgångar låses upp med Rätta resultat
  const rader = o.map((m, i) => ({ m, i })).sort((x, y) => (x.m.bana || 999) - (y.m.bana || 999));
  const pool = harGrupper(); // pool- och gruppspel visas med en ruta per pool eller grupp
  const ORD = arGrupp() ? 'Grupp' : 'Pool';
  const titel = `${esc(T.namn)} – omgång ${visadOmgang + 1} av ${T.antalOmgangar}`;
  // Delarna som omgången visas i: en per pool/grupp, annars alla matcher i en enda
  const delar = !pool ? [{ rader }] : T.pooler.map((ids, pi) => ({
    namn: `${ORD} ${pi + 1}`, ids, rader: rader.filter(r => r.m.pool === pi)
  }));
  const medlemmar = d => d.ids ? `<p class="medlemmar">${d.ids.map(id => `<span>${lagText(id)}</span>`).join('')}</p>` : '';
  const typHuvud = arPool() ? '<th>Match</th>' : '';
  const typCell = m => arPool() ? `<td class="typ">${POOLTYP[m.typ]}</td>` : '';
  const vilar = d => d.rader.length ? '' : '<p class="liten">Inga matcher i den här omgången.</p>';
  // Lista för anslagstavlan: syns bara på utskriften, med tomma rutor att fylla i för hand
  const tavlaTabell = d => `<table><tr><th>Bana</th>${typHuvud}<th>Lag</th><th>Poäng</th><th>Poäng</th><th>Lag</th></tr>
  ${d.rader.map(({ m }) => `<tr><td class="bana">${m.b === null || m.wo ? '–' : m.bana || ''}</td>${typCell(m)}<td>${lagText(m.a)}</td>
    <td class="ruta">${m.wo ? m.sa : m.b === null && !pool ? '13' : ''}</td><td class="ruta">${m.wo ? m.sb : m.b === null && !pool ? '7' : ''}</td>
    <td>${m.b === null ? (pool ? 'Fri, poänglös vinst' : 'Frirond') : lagText(m.b)}</td></tr>`).join('')}
  </table>`;
  const tavlan = `<div class="tavla${pool ? ' tavlapool' : ''}"><h2>${titel}</h2>
  ${delar.map(d => `<div class="del">${d.namn ? `<h3>${d.namn}</h3>` : ''}${medlemmar(d)}${d.rader.length ? tavlaTabell(d) : vilar(d)}</div>`).join('')}</div>`;
  const matchTabell = d => `<table><tr><th>Bana</th>${typHuvud}<th>Lag</th><th class="tal">Resultat</th><th>Lag</th></tr>
  ${d.rader.map(({ m, i }) => m.b === null
    ? `<tr><td>–</td>${typCell(m)}<td>${lagText(m.a)}</td><td class="tal">${pool ? 'Fri' : '13 – 7'}</td><td>${pool ? 'Poänglös vinst' : 'Frirond'}</td></tr>`
    : `<tr><td>${m.wo ? 'WO' : m.bana || 'Väntar'}</td>${typCell(m)}<td>${lagText(m.a)}</td>
       <td class="tal resultat"><input class="res" type="number" min="0" max="13" id="a${i}" data-match="${i}" value="${m.sa ?? ''}" ${last ? 'disabled' : ''}>
       – <input class="res" type="number" min="0" max="13" id="b${i}" data-match="${i}" value="${m.sb ?? ''}" ${last ? 'disabled' : ''}></td>
       <td>${lagText(m.b)}</td></tr>`).join('')}
  </table>`;
  const skarm = pool
    ? `<h2>${titel}</h2>${delar.map(d => `<section class="del"><h2>${d.namn}</h2>${medlemmar(d)}${d.rader.length ? matchTabell(d) : vilar(d)}</section>`).join('')}`
    : `<section><h2>${titel}</h2>${matchTabell(delar[0])}</section>`;
  return `${tavlan}
  <p class="rad dolj"><button class="huvud" data-gor="tavla">Skriv ut för anslagstavlan</button>
    <button data-gor="skriv">Skriv ut omgången med resultat</button>
    ${!senaste && !harCupresultat() ? `<button data-gor="ratta">${rattar === visadOmgang ? 'Klar med rättningen' : 'Rätta resultat'}</button>` : ''}</p>
  <p class="rad dolj">${T.omgangar.map((_, i) => `<button data-gor="omg" data-i="${i}" ${i === visadOmgang ? 'class="huvud"' : ''}>Omgång ${i + 1}</button>`).join('')}</p>
  ${rattar === visadOmgang && !senaste ? `<div class="varning dolj">Du rättar en tidigare omgång. ${arPool() ? 'Byter en match vinnare ändras de senare matcherna i den poolen.' : arGrupp() ? 'Tabellen räknas om.' : 'Tabellen räknas om, men redan lottade omgångar ändras inte. Är den senaste omgången inte påbörjad kan du lotta om den med knappen under omgången.'}</div>` : ''}
  ${T.varningar[visadOmgang] ? `<div class="varning">${T.varningar[visadOmgang]}</div>` : ''}
  ${skarm}
  <div class="rad dolj" id="status"></div>`;
}

// Knapparna under omgången. Ritas separat så att markören inte hoppar när man skriver
function ritaStatus() {
  const s = $('status');
  if (!s || visadOmgang !== T.omgangar.length - 1) return;
  const o = T.omgangar[visadOmgang];
  const kvar = o.filter(m => m.b !== null && m.sa === null).length;
  let html = kvar ? `<span>${kvar} resultat saknas.</span>` : '';
  if (T.omgangar.length < T.antalOmgangar) html += `<button class="huvud" data-gor="lotta" ${kvar ? 'disabled' : ''}>Lotta omgång ${T.omgangar.length + 1}</button>`;
  else if (!kvar) html += '<button class="huvud" data-gor="flik" data-i="slutspel">Till slutspelet</button>';
  const paborjad = o.some(m => m.b !== null && !m.wo && m.sa !== null);
  if (!harGrupper() && !arCup() && !paborjad && !harCupresultat()) html += `<button data-gor="lottaom">Lotta om omgång ${T.omgangar.length}</button>`;
  if (!harCupresultat()) html += '<button data-gor="angra">Ångra senaste lottningen</button>';
  s.innerHTML = html;
}

// Poolspelets "tabell": varje pool med vinster, förluster och vart laget går
// Gruppspelets tabeller: vinster, förluster, poäng och placering i varje grupp
function vyGrupper() {
  if (!T.omgangar.length) return '<section>Grupperna visas när första omgången är lottad.</section>';
  const tab = gruppTabeller(T.pooler, T.omgangar, T.lag);
  return `<p class="rad dolj"><button class="huvud" data-gor="skriv">Skriv ut grupperna</button></p>
  ${tab.map((rader, gi) => `<section><h2>${esc(T.namn)} – grupp ${gi + 1}</h2>
    <table><tr><th>Plac</th><th>Lag</th><th>Klubb</th><th class="tal">Matcher</th><th class="tal">Vinster</th><th class="tal">Poäng</th><th class="tal">+/−</th></tr>
    ${rader.map((r, i) => `<tr><td>${i + 1}</td><td>${lagNamn(lagMed(r.id))}${r.lottad ? ' <span class="liten">(placering lottad)</span>' : ''}</td><td>${esc(lagMed(r.id).klubb)}</td><td class="tal">${r.spelade}</td>
      <td class="tal">${r.v}</td><td class="tal">${r.plus}–${r.minus}</td><td class="tal">${r.plus - r.minus}</td></tr>`).join('')}
    </table></section>`).join('')}`;
}

function vyPooler() {
  if (arGrupp()) return vyGrupper();
  if (!T.omgangar.length) return '<section>Poolerna visas när första omgången är lottad.</section>';
  const u = poolUtfall(T.omgangar);
  return `<p class="rad dolj"><button class="huvud" data-gor="skriv">Skriv ut poolerna</button></p>
  ${T.pooler.map((ids, pi) => {
    const rader = ids.map(id => ({ l: lagMed(id), v: u.vinster.get(id) || 0, f: u.forluster.get(id) || 0, lage: u.lage.get(id) }))
      .sort((x, y) => y.v - x.v || x.f - y.f || y.l.poang - x.l.poang);
    return `<section><h2>${esc(T.namn)} – pool ${pi + 1}</h2>
    <table><tr><th>Lag</th><th>Klubb</th><th class="tal">Vinster</th><th class="tal">Förluster</th><th>Går till</th></tr>
    ${rader.map(r => `<tr><td>${lagNamn(r.l)}</td><td>${esc(r.l.klubb)}</td><td class="tal">${r.v}</td><td class="tal">${r.f}</td>
      <td>${r.lage ? r.lage + '-slutspel' : 'Spelar vidare'}</td></tr>`).join('')}
    </table></section>`;
  }).join('')}`;
}

function vyTabell() {
  if (harGrupper()) return vyPooler();
  if (!T.omgangar.length) return '<section>Tabellen visas när första omgången är lottad.</section>';
  return `<p class="rad dolj"><button class="huvud" data-gor="skriv">Skriv ut tabellen</button></p>
  <section><h2>${esc(T.namn)} – tabell</h2>
  <table><tr><th>Plac</th><th>Lag</th><th class="tal">Matcher</th><th class="tal">Vinster</th><th class="tal">Buchholz</th><th class="tal">Fin-BH</th><th class="tal">Poäng</th><th class="tal">+/−</th></tr>
  ${tabell(T.lag, T.omgangar).map((r, i) => `<tr><td>${i + 1}</td><td>${lagText(r.lag.id)}</td><td class="tal">${r.spelade}</td>
    <td class="tal">${r.vinster}</td><td class="tal">${r.bh}</td><td class="tal">${r.fbh}</td>
    <td class="tal">${r.gjorda}–${r.inslappta}</td><td class="tal">${r.gjorda - r.inslappta}</td></tr>`).join('')}
  </table></section>`;
}

// Slutplaceringen. res är null tills grundspelet och alla slutspel är färdigspelade
function beraknaSlut() {
  let ordnade = null, vinsterAv = null;
  if (grundspelKlart() && T.cuper.length) {
    if (arCup()) {
      const spelade = T.cuper.flatMap(c => cupTrad(c).flat().filter(m => m.res));
      ordnade = [...T.lag].sort((a, b) => b.poang - a.poang || a.nr - b.nr).map(l => l.id);
      vinsterAv = id => spelade.filter(m => m.vinnare === id).length;
      // Utan färdig B-turnering finns ingen slutplacering
      const f = forstaForlorare(T.cuper[0]);
      if (!f || (f.filter(id => !lagMed(id).utgatt).length >= 2 && T.cuper.length < 2)) ordnade = null;
    } else if (arGrupp()) { // grupplacering avgör ordningen för lag utanför slutspelen
      const o = gruppOrdning(T.pooler, T.omgangar, T.lag);
      ordnade = o.map(r => r.id); vinsterAv = id => o.find(r => r.id === id).v;
    } else if (arPool()) {
      const u = poolUtfall(T.omgangar);
      ordnade = [...T.lag].sort((a, b) => b.poang - a.poang || a.nr - b.nr).map(l => l.id);
      vinsterAv = id => u.vinster.get(id) || 0;
    } else {
      const t = tabell(T.lag, T.omgangar);
      ordnade = t.map(r => r.lag.id);
      vinsterAv = id => t.find(r => r.lag.id === id).vinster;
    }
  }
  if (ordnade) ordnade.sort((x, y) => !!lagMed(x).utgatt - !!lagMed(y).utgatt); // utgångna lag sist
  return { res: ordnade && slutresultat(T.cuper, ordnade), vinsterAv };
}

// Rapporten till SBF Online (TB § 5.16): de åtta främsta lagen, med klubb och licensnummer
function vySbf(knappar) {
  const { res } = beraknaSlut();
  const rader = (res || []).slice(0, 8).flatMap(x => lagMed(x.id).spelare.map((s, i) =>
    `<tr><td>${i ? '' : x.plac}</td><td>${esc(`${s.fornamn} ${s.efternamn}`)}</td><td>${esc(s.klubb)}</td><td>${s.licens ? esc(s.licens) : 'saknas'}</td></tr>`));
  const falt = (id, text, typ) => `<label>${text} <input id="${id}" type="${typ}" value="${esc(T[id])}"></label>`;
  return `${knappar}
  <p class="rad dolj">${falt('datum', 'Datum', 'date')}${falt('ledare', 'Tävlingsledare', 'text')}${falt('domare', 'Domare', 'text')}</p>
  <section><h2>${esc(T.namn)} – rapport till SBF</h2>
  <p>Datum: <span data-visa="datum">${esc(T.datum)}</span><br>Tävlingsledare: <span data-visa="ledare">${esc(T.ledare)}</span><br>
    Domare: <span data-visa="domare">${esc(T.domare)}</span><br>Antal deltagande lag: ${T.lag.length}</p>
  ${res ? `<table><tr><th>Plac</th><th>Spelare</th><th>Klubb</th><th>Licensnummer</th></tr>${rader.join('')}</table>`
    : '<p>Rapporten visas när grundspelet och alla slutspel är färdigspelade.</p>'}
  <p class="liten dolj">Ska vara inrapporterad i SBF Online senast tre dagar efter tävlingen.</p></section>`;
}

// Utskrivbara listor. Bara den valda listan visas och skrivs ut
function vyListor() {
  if (!T.lag.length) return '<section>Läs in en lagfil först.</section>';
  const spelarNamn = s => esc(`${s.fornamn} ${s.efternamn}`);
  const knappar = LISTNAMN;
  let rubrik = knappar.find(k => k[0] === lista)[1];
  const knapprad = `<p class="rad dolj">${knappar.map(([id, text]) => `<button data-gor="lista" data-i="${id}" ${id === lista ? 'class="huvud"' : ''}>${text}</button>`).join('')}
    <button data-gor="skriv">Skriv ut listan</button></p>`;
  if (lista === 'sbf') return vySbf(knapprad);
  let huvud, rader;
  let tomt = '';
  if (lista === 'slut') {
    huvud = ['Plac', 'Lag', 'Klubb', 'Slutspel', arCup() ? 'Vinster' : arGrupp() ? 'Vinster i gruppspelet' : arPool() ? 'Vinster i poolspelet' : 'Vinster i grundspelet'];
    const { res, vinsterAv } = beraknaSlut();
    if (!res) tomt = 'Slutresultatet visas när grundspelet och alla slutspel är färdigspelade.';
    rader = (res || []).map(x => {
      const l = lagMed(x.id);
      return [x.plac, l.spelare.map(spelarNamn).join(', '), esc(l.klubb), x.cup || '–', vinsterAv(x.id)];
    });
  } else if (lista === 'spelare') {
    const spelare = T.lag.flatMap(l => l.spelare.map(s => ({ s, p: T.ranking[s.licens] || 0 })))
      .sort((a, b) => b.p - a.p || a.s.efternamn.localeCompare(b.s.efternamn, 'sv') || a.s.fornamn.localeCompare(b.s.fornamn, 'sv'));
    huvud = ['Plac', 'Spelare', 'Klubb', 'Ranking'];
    // Spelare med samma poäng får samma placering
    rader = spelare.map(x => [spelare.findIndex(y => y.p === x.p) + 1, spelarNamn(x.s), esc(x.s.klubb), x.p]);
  } else {
    const lag = [...T.lag].sort(lista === 'lagranking' ? (a, b) => b.poang - a.poang || a.nr - b.nr : (a, b) => a.nr - b.nr);
    huvud = [lista === 'lagranking' ? 'Seedning' : 'Nr', 'Spelare', 'Klubb', 'Ranking'];
    rader = lag.map((l, i) => [lista === 'lagranking' ? i + 1 : l.nr, l.spelare.map(spelarNamn).join(', '), esc(l.klubb), l.poang]);
  }
  return `${knapprad}
  <section><h2>${esc(T.namn)} – ${rubrik.toLowerCase()}</h2>
  ${tomt ? `<p>${tomt}</p>` : ''}
  <table><tr>${huvud.map(h => `<th>${h}</th>`).join('')}</tr>
  ${rader.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}
  </table></section>`;
}

function cupHtml(cup, c) {
  const trad = cupTrad(cup);
  const namn = n => n === trad.length - 1 ? 'Final' : n === trad.length - 2 ? 'Semifinal' : n === trad.length - 3 ? 'Kvartsfinal' : `Rond ${n + 1}`;
  const segrare = trad[trad.length - 1][0].vinnare;
  return `<section><h2>${cup.namn}${segrare !== null ? ` – vinnare: ${lagText(segrare)}` : ''}</h2>
  <div class="trad">${trad.map((rond, r) => `<div class="rond"><strong>${namn(r)}</strong>
    ${rond.map((m, i) => {
      const spel = m.a !== -1 && m.b !== -1;
      const redo = spel && m.a !== null && m.b !== null;
      // Ett resultat låses när nästa match redan är spelad
      const nasta = cup.resultat[`${r + 1}-${Math.floor(i / 2)}`];
      const lagrad = (id, sida) => `<div class="${m.res && m.vinnare === id ? 'vinnare' : ''}">
        <span>${id === null ? 'Väntar' : id === -1 ? '–' : lagText(id)}</span>
        ${redo ? `<input class="res" type="number" min="0" max="13" id="c${c}-${m.nyckel}-${sida}" data-cup="${c}" data-nyckel="${m.nyckel}" value="${m.res ? m.res['s' + sida] : ''}" ${nasta ? 'disabled' : ''}>` : ''}</div>`;
      if (!spel) return `<div class="cupmatch">${lagrad(m.a === -1 ? m.b : m.a, 'a')}<div class="liten">Står över</div></div>`;
      return `<div class="cupmatch">${redo && !m.res ? `<div class="liten">${m.bana ? 'Bana ' + m.bana : 'Väntar på bana'}</div>` : ''}${lagrad(m.a, 'a')}${lagrad(m.b, 'b')}</div>`;
    }).join('')}</div>`).join('')}</div></section>`;
}

// Slutspelsträd för anslagstavlan: ett blad per slutspel, med rutor att fylla i
function cupTavla(cup) {
  const trad = cupTrad(cup);
  const lagrad = (id, poang, utanRuta) => `<div><span>${id === null || id === -1 ? '' : lagText(id)}</span>${utanRuta ? '' : `<b>${poang}</b>`}</div>`;
  // Texten blir större ju färre matcher trädet har, så att det fyller pappret
  const forsta = trad[0].length;
  const pt = forsta <= 2 ? 16 : forsta <= 4 ? 14 : forsta <= 8 ? 9.5 : 6.5;
  return `<div class="tavla tavlatrad" style="--pt:${pt}pt"><h2>${esc(T.namn)} – ${cup.namn}</h2>
  <div class="trad">${trad.map((rond, r) => `<div class="rond"><strong>${r === trad.length - 1 ? 'Final' : r === trad.length - 2 ? 'Semifinal' : r === trad.length - 3 ? 'Kvartsfinal' : 'Rond ' + (r + 1)}</strong>
    ${rond.map(m => m.a === -1 || m.b === -1
      ? `<div class="cupmatch">${lagrad(m.a === -1 ? m.b : m.a, '', true)}<div class="liten">Står över</div></div>`
      : `<div class="cupmatch"><div class="liten">Bana ${m.bana || '____'}</div>${lagrad(m.a, m.res ? m.res.sa : '')}${lagrad(m.b, m.res ? m.res.sb : '')}</div>`).join('')}</div>`).join('')}
    <div class="rond"><strong>Vinnare</strong><div class="cupmatch">${lagrad(trad[trad.length - 1][0].vinnare, '')}</div></div>
  </div></div>`;
}

// Poolspelets fördelning till A–D bestäms av poolerna, så här finns inget att fylla i
function poolFordelning() {
  const u = poolUtfall(T.omgangar);
  const bokstaver = Object.keys(u.cuper);
  const antal = bokstaver.map(b => `${b}: ${u.cuper[b].length} lag`).join(', ');
  return `<section class="dolj"><h2>Slutspel efter poolspelet</h2>
    <p>${antal}. Lagen seedas efter ranking. Varje slutspel har högst ett lag från varje pool, så poolkamrater möts inte.</p>
    <p class="rad"><button class="huvud" data-gor="slutspel">${T.cuper.length ? 'Gör om slutspelen' : 'Skapa slutspelen'}</button></p></section>`;
}

function vySlutspel() {
  if (arCup() && !T.cuper.length) return '<section>Tryck "Lotta slutspelet" på fliken Lag.</section>';
  if (!grundspelKlart()) return `<section>Slutspelet skapas när alla ${arPool() ? 'tre poolomgångar' : 'omgångar i grundspelet'} är färdigspelade.</section>`;
  if (!cupText) cupText = T.cuper.length ? T.cuper.map(c => c.platser.filter(p => p !== -1).length).join(', ') : '';
  return `${T.cuper.map(cupTavla).join('')}
  ${T.cuper.length ? `<p class="rad dolj"><button class="huvud" data-gor="tavla">Skriv ut alla slutspel</button>
    ${T.cuper.map((cup, c) => `<button data-gor="tavlacup" data-i="${c}">Skriv ut ${cup.namn}</button>`).join('')}</p>` : ''}
  ${arCup() ? `<section class="dolj"><p>${T.cuper.length < 2 ? 'B-turneringen skapas när alla lag har spelat sin första match.' : 'B-turneringen består av lagen som förlorade sin första match.'}</p>
    ${harCupresultat() ? '' : '<p class="rad"><button data-gor="angracup">Ångra lottningen</button></p>'}</section>`
  : arPool() ? poolFordelning() : `<section class="dolj"><h2>Fördelning</h2>
    <p class="rad"><label>Antal lag i A, B, C … <input id="cupantal" size="20" placeholder="8, 8, 8" value="${esc(cupText)}"></label>
    <button class="huvud" data-gor="slutspel">${T.cuper.length ? 'Gör om slutspelet' : 'Skapa slutspel'}</button></p>
    <p class="liten">Tävlingen har ${aktivaLag().length} lag kvar. ${arGrupp() ? 'Gruppettorna kommer först, sedan tvåorna och så vidare.' : 'De bästa i tabellen hamnar i A.'}</p></section>`}
  ${T.cuper.map(cupHtml).join('')}`;
}

function rita() {
  const flikar = [['start', 'Lag'], ['listor', 'Listor'], ['omgangar', 'Omgångar'], ['tabell', harGrupper() ? GRUPPNAMN() : 'Tabell'], ['slutspel', 'Slutspel']]
    .filter(([id]) => !(arCup() && (id === 'omgangar' || id === 'tabell')));
  const stor = document.body.classList.contains('storbild');
  $('flikar').innerHTML = flikar.map(([id, text]) =>
    `<button class="visa ${flik === id ? 'aktiv' : ''}" data-gor="flik" data-i="${id}">${text}</button>`).join('') +
    `<button class="forst" data-gor="kopia">Spara tävlingen</button><button data-gor="skriv">Skriv ut</button><button class="visa" data-gor="storbild">${stor ? 'Stäng storbild' : 'Storbild'}</button>`;
  if (!flikar.some(f => f[0] === flik)) flik = 'start';
  $('innehall').innerHTML = { start: vyStart, listor: vyListor, omgangar: vyOmgangar, tabell: vyTabell, slutspel: vySlutspel }[flik]();
  ritaStatus();
}

// ---------- Klick och inmatning ----------

document.addEventListener('click', e => {
  const k = e.target.closest('[data-gor]');
  if (!k) return;
  const i = k.dataset.i;
  ({
    flik: () => { efterUtskrift(); flik = i; rattar = -1; rita(); },
    lista: () => { lista = i; rita(); },
    omg: () => { visadOmgang = Number(i); rattar = -1; rita(); },
    ratta: () => { rattar = rattar === visadOmgang ? -1 : visadOmgang; rita(); },
    lag: lasInLag, ranking: lasInRanking, kopia: sparaKopia, oppna: oppnaKopia, rensa,
    lotta, lottaom: lottaOm, angra: angraLottning, slutspel: skapaSlutspel,
    angracup: () => { if (confirm('Ta bort lottningen?')) { T.cuper = []; flik = 'start'; spara(); rita(); } },
    nyttlag: () => redigeraLag(null), andralag: () => redigeraLag(Number(i)),
    sparalag: sparaLag, avbrytlag: () => { redigering = null; rita(); },
    utga: () => lagUtgar(Number(i)), aterin: () => lagAterin(Number(i)),
    // Slutspelssidan skrivs alltid ut som slutspelsträd (liggande, stort)
    skriv: () => {
      efterUtskrift();
      if (flik === 'slutspel' && T.cuper.length) { document.body.classList.add('tavelutskrift'); skrivUt(true); } else skrivUt(false);
    },
    tavla: () => { document.body.classList.add('tavelutskrift'); skrivUt(flik === 'slutspel'); },
    tavlacup: () => skrivTavlaCup(Number(i)),
    storbild: () => { document.body.classList.toggle('storbild'); rita(); }
  })[k.dataset.gor]();
});

document.addEventListener('change', e => {
  const t = e.target;
  // Högst 13 poäng. Rutan återställs till det som var sparat
  if (t.classList.contains('res') && Number(t.value) > 13) { alert('Högst 13 poäng.'); return rita(); }
  if (t.dataset.match !== undefined) sattResultat(Number(t.dataset.match));
  else if (t.dataset.cup !== undefined) sattCupResultat(Number(t.dataset.cup), t.dataset.nyckel);
  else if (['datum', 'ledare', 'domare'].includes(t.id)) {
    T[t.id] = t.value; spara();
    document.querySelector(`[data-visa="${t.id}"]`).textContent = t.value; // utan att rita om, så att markören blir kvar
  }
  else if (t.id === 'namn') { T.namn = t.value; spara(); }
  else if (t.id === 'antalGrupper') { T.antalGrupper = Math.max(1, parseInt(t.value, 10) || 1); T.antalOmgangar = foreslagOmgangar(); spara(); rita(); }
  else if (t.id === 'spelform') { T.spelform = t.value; T.antalOmgangar = foreslagOmgangar(); spara(); rita(); }
  else if (t.id === 'antalOmg') { T.antalOmgangar = Math.max(1, T.omgangar.length, parseInt(t.value, 10) || 1); t.value = T.antalOmgangar; spara(); }
  else if (t.id === 'banor') { T.banor = Math.max(1, parseInt(t.value, 10) || 1); t.value = T.banor; spara(); }
});

// Återgå till vanlig utskrift efteråt
window.addEventListener('afterprint', efterUtskrift);

document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (e.target.id === 'cupantal') cupText = e.target.value;
  else if (d.spelare !== undefined) redigering.spelare[d.spelare][d.falt] = e.target.value;
});

// Retur sparar laget
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.spelare !== undefined) sparaLag(); });

// Menyvalen i Mac-appen
// Lotta nästa omgång från menyn: bara när förra omgången är färdigspelad (som knappen)
function lottaFranMeny() {
  const f = T.omgangar.length === 0 ? T.lag.length > 1 : T.omgangar.length < T.antalOmgangar && klar(T.omgangar[T.omgangar.length - 1]) && !harCupresultat();
  if (f) lotta();
}
if (iApp) ptApp.onMeny(val => {
  if (val.startsWith('flik:')) { efterUtskrift(); flik = val.slice(5); rita(); return; }
  ({ spara: sparaKopia, oppna: oppnaKopia, ny: rensa, skriv: () => skrivUt(false), lotta: lottaFranMeny,
     storbild: () => { document.body.classList.toggle('storbild'); rita(); } })[val]();
});

rita();
