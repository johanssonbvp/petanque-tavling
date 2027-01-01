/* ============================================================
   BYT SPELARE – byter ut en spelare i ett lag, med hjälp av
   licensregistret från SBF Online.
   ============================================================ */

// En spelare i registret: [licens, förnamn, efternamn, klubb, 1 om licensen finns i senaste licensfilen]
const registernamn = x => `${x[1]} ${x[2]}`;

// Laget som redan har spelaren, eller null. Lag som har utgått räknas inte.
function lagMedLicens(licens, utom) {
  if (!licens) return null;
  return tavling().lag.find(l => l.id !== utom && !l.utgatt && l.spelare.some(s => s.licens === licens)) || null;
}

const lagetiketten = l => l.nr ? `lag ${l.nr}` : lagnamn(l);

// Har någon match fått ett resultat? Vakanta vinster räknas inte.
function harBorjat(t) {
  return t.pooler.flatMap(p => p.matcher).concat(t.omgangar.flatMap(o => o.matcher.filter(m => m.lag2))).some(harPoang);
}

// Gör en post i registret till en spelare i ett lag
const tillSpelare = x => ({ namn: registernamn(x), fornamn: x[1], efternamn: x[2], licens: x[0], klubb: x[3] });

// Söker på namn eller licensnummer i registret, i en klubb eller i alla
function sokSpelare(text, klubb, lagetsKlubbar) {
  const ord = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const passar = x => ord.every(o => /^\d+$/.test(o) ? x[0].startsWith(o) : `${x[1]} ${x[2]}`.toLowerCase().includes(o));
  let traffar = ord.length || klubb ? spelarregister.filter(passar) : [];
  let alla = false;
  if (klubb) {
    const iKlubb = traffar.filter(x => x[3] === klubb);
    // Finns ingen träff i klubben visas träffar från alla klubbar i stället
    if (iKlubb.length || !ord.length) traffar = iKlubb; else alla = traffar.length > 0;
  }
  const egen = x => lagetsKlubbar.includes(x[3]) ? 0 : 1;
  const exakt = x => x[0] === text.trim() ? 0 : 1;
  traffar.sort((a, b) => exakt(a) - exakt(b) || egen(a) - egen(b) || a[2].localeCompare(b[2], "sv") || a[1].localeCompare(b[1], "sv"));
  return { traffar, alla };
}

function bytRuta(lagId) {
  const t = tavling(), d = $("bytruta"), lagen = t.lag.filter(l => !l.utgatt).sort((a, b) => (a.nr || 999) - (b.nr || 999) || lagnamn(a).localeCompare(lagnamn(b), "sv"));
  if (!lagen.length) { besked("Det finns inga lag i tävlingen."); return; }
  let lag = lagId ? hittaLag(lagId) : null, ut = null, inn = null;
  const klubbarna = [...new Set(spelarregister.map(x => x[3]))].sort((a, b) => a.localeCompare(b, "sv"));
  d.innerHTML = `<h2>Byt spelare</h2>
    <label class="bytfalt">Lag<select id="bytLag"><option value="">Välj lag</option>${lagen.map(l => `<option value="${l.id}" ${lag === l ? "selected" : ""}>${l.nr ? l.nr + ". " : ""}${esc(lagnamn(l))}</option>`).join("")}</select></label>
    <fieldset id="bytUt"></fieldset>
    <div class="bytsok"><label>Ny spelare<input id="bytText" autocomplete="off" placeholder="Namn eller licensnummer"></label>
      <label>Klubb<select id="bytKlubb"><option value="">Alla klubbar</option>${klubbarna.map(k => `<option>${esc(k)}</option>`).join("")}</select></label></div>
    <div id="bytLista" class="bytlista"></div><div id="bytSummering" aria-live="polite"></div>
    <div class="knappar"><button data-byt="avbryt">Avbryt</button><button class="huvud" data-byt="klar" disabled>Byt spelare</button></div>`;

  const poang = s => rankinglista()[s.licens] || 0;
  function visaLag() {
    ut = lag && lag.spelare.length === 1 ? 0 : null; inn = null;
    $("bytUt").innerHTML = lag ? `<legend>Vem ska bytas ut?</legend>${lag.spelare.map((s, i) => `<label class="val"><input type="radio" name="bytut" value="${i}" ${ut === i ? "checked" : ""}><span>${esc(s.namn)} <span class="dov">${esc([s.klubb, s.licens].filter(Boolean).join(" · "))}</span></span></label>`).join("")}` : "";
    const k = lag ? klubbar(lag) : [];
    $("bytKlubb").value = k.length === 1 && klubbarna.includes(k[0]) ? k[0] : "";
    visaLista();
  }
  function visaLista() {
    const { traffar, alla } = sokSpelare($("bytText").value, $("bytKlubb").value, lag ? klubbar(lag) : []);
    $("bytLista").innerHTML = !spelarregister.length ? `<p class="dov">Inget licensregister är importerat. Stäng rutan och välj <b>Importera licensregister</b> under Skapa lag.</p>`
      : !traffar.length ? `<p class="dov">${$("bytText").value.trim() ? "Ingen spelare hittades. Saknas spelaren i registret skriver Ni in namnet med knappen Ändra under Skapa lag." : "Skriv ett namn eller licensnummer, eller välj en klubb."}</p>`
      : (alla ? `<p class="dov">Ingen träff i ${esc($("bytKlubb").value)}. Visar alla klubbar.</p>` : "") + traffar.slice(0, 60).map(x => {
        const annat = lagMedLicens(x[0]);
        return `<button class="bytrad ${inn && inn[0] === x[0] ? "vald" : ""}" data-licens="${x[0]}" ${annat ? "disabled" : ""}><span>${esc(registernamn(x))}</span>
          <span class="dov">${esc(x[3])} · ${x[0]}${annat ? ` · redan i ${esc(lagetiketten(annat))}` : registerinfo && !x[4] ? " · saknas i licensregistret" : ""}</span></button>`;
      }).join("") + (traffar.length > 60 ? `<p class="dov">Visar 60 av ${traffar.length}. Skriv mer av namnet.</p>` : "");
    visaSummering();
  }
  function visaSummering() {
    const klar = lag && ut !== null && inn;
    d.querySelector('[data-byt="klar"]').disabled = !klar;
    if (!klar) { $("bytSummering").innerHTML = ""; return; }
    const gammal = lag.spelare[ut], ny = tillSpelare(inn), efter = lag.spelare.map((s, i) => i === ut ? ny : s);
    const fore = lagranking(lag, rankinglista()), nu = efter.reduce((s, x) => s + poang(x), 0), k = [...new Set(efter.map(s => s.klubb).filter(Boolean))];
    const varning = [];
    if (registerinfo && !inn[4]) varning.push("Spelaren finns inte i den senast importerade licensfilen. Kontrollera licensen på SBF Online.");
    if (k.length > 1) varning.push(`Laget får spelare från olika klubbar (${k.map(esc).join(" och ")}). Det räknas som ett mixat lag (MXD) i lottningen.`);
    if (harBorjat(t)) varning.push("Tävlingen har börjat. Kontrollera med domaren att bytet är tillåtet.");
    if (arLottad(t) && fore !== nu) varning.push("Lagets ranking ändras, men seedningen och lottningen är oförändrade.");
    $("bytSummering").innerHTML = `<p class="bytefter"><s>${esc(gammal.namn)}</s> → <b>${esc(ny.namn)}</b><br><span class="dov">Lagets ranking: ${fore} blir ${nu}.${lag.telefon ? ` Telefonnumret ${esc(lag.telefon)} ligger kvar.` : ""}</span></p>
      ${varning.length ? `<ul class="bytvarning">${varning.map(v => `<li>${v}</li>`).join("")}</ul>` : ""}`;
  }

  d.onchange = e => {
    if (e.target.id === "bytLag") { lag = e.target.value ? hittaLag(e.target.value) : null; visaLag(); }
    else if (e.target.name === "bytut") { ut = Number(e.target.value); visaSummering(); }
    else if (e.target.id === "bytKlubb") visaLista();
  };
  d.oninput = e => { if (e.target.id === "bytText") { inn = null; visaLista(); } };
  d.onkeydown = e => {
    // Enter i sökrutan väljer spelaren när det bara finns en möjlig träff
    if (e.key !== "Enter" || e.target.id !== "bytText") return;
    e.preventDefault();
    const val = d.querySelectorAll(".bytrad:not(:disabled)"); if (val.length === 1) val[0].click();
  };
  d.onclick = e => {
    const rad = e.target.closest("[data-licens]"), knapp = e.target.dataset.byt;
    if (rad) {
      inn = spelarregister.find(x => x[0] === rad.dataset.licens);
      d.querySelectorAll(".bytrad").forEach(r => r.classList.toggle("vald", r === rad));
      visaSummering(); $("bytSummering").scrollIntoView({ block: "nearest" });
    }
    if (knapp === "avbryt") d.close();
    if (knapp === "klar") {
      const gammal = lag.spelare[ut], ny = tillSpelare(inn), id = lag.id, plats = ut;
      d.close();
      andra(`Bytte spelare i ${lagetiketten(lag)}: ${gammal.namn}${gammal.licens ? ` (${gammal.licens})` : ""} ut, ${ny.namn} (${ny.licens}) in`, () => { hittaLag(id).spelare[plats] = ny; });
      besked(`${ny.namn} har ersatt ${gammal.namn}. Tryck på Ångra om det blev fel.`);
    }
  };
  visaLag();
  d.showModal();
  (lag ? $("bytText") : $("bytLag")).focus();
}
