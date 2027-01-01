/* ============================================================
   EXCEL – gör en enkel .xlsx-fil av tabellerna i ett dokument.
   En .xlsx-fil är en zip-fil med några små textfiler i.
   ============================================================ */

// Kontrollsumma som zip-filer behöver för varje fil
function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); }
  return ~c >>> 0;
}

// Packar ihop filer till en zip-fil, utan komprimering
function skapaZip(filer) {
  const kod = new TextEncoder(), delar = [], register = [];
  let plats = 0;
  const huvud = (falt) => { // falt är en lista med [värde, antal byte]
    const ut = new Uint8Array(falt.reduce((s, f) => s + f[1], 0)); let i = 0;
    falt.forEach(([v, n]) => { for (let k = 0; k < n; k++) ut[i++] = v / 2 ** (8 * k) & 255; });
    return ut;
  };
  filer.forEach(([namn, text]) => {
    const n = kod.encode(namn), d = kod.encode(text), crc = crc32(d);
    const gemensamt = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const lokal = huvud([[0x04034b50, 4], ...gemensamt]);
    register.push(huvud([[0x02014b50, 4], [20, 2], ...gemensamt, [0, 2], [0, 2], [0, 2], [0, 4], [plats, 4]]), n);
    delar.push(lokal, n, d);
    plats += lokal.length + n.length + d.length;
  });
  const langd = register.reduce((s, r) => s + r.length, 0);
  const slut = huvud([[0x06054b50, 4], [0, 2], [0, 2], [filer.length, 2], [filer.length, 2], [langd, 4], [plats, 4], [0, 2]]);
  const alla = [...delar, ...register, slut], ut = new Uint8Array(plats + langd + slut.length);
  let i = 0; alla.forEach(a => { ut.set(a, i); i += a.length; });
  return ut;
}

const kolumnnamn = i => (i >= 26 ? kolumnnamn(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + i % 26);

// rader: lista med { celler: [text eller tal], stil: 0 vanlig, 1 fet, 2 rubrik }
function skapaXlsx(bladnamn, rader) {
  const x = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const bredd = [];
  rader.forEach(r => r.stil !== 2 && r.celler.length > 1 && r.celler.forEach((c, i) => { bredd[i] = Math.min(60, Math.max(bredd[i] || 8, String(c).length + 2)); }));
  const cell = (c, i, nr, stil) => c === "" ? "" : typeof c === "number" ? `<c r="${kolumnnamn(i)}${nr}" s="${stil}"><v>${c}</v></c>`
    : `<c r="${kolumnnamn(i)}${nr}" s="${stil}" t="inlineStr"><is><t xml:space="preserve">${x(c)}</t></is></c>`;
  const huvud = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', bas = "http://schemas.openxmlformats.org/";
  return skapaZip([
    ["[Content_Types].xml", `${huvud}<Types xmlns="${bas}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `${huvud}<Relationships xmlns="${bas}package/2006/relationships"><Relationship Id="rId1" Type="${bas}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${huvud}<workbook xmlns="${bas}spreadsheetml/2006/main" xmlns:r="${bas}officeDocument/2006/relationships"><sheets><sheet name="${x(bladnamn.replace(/[\\/?*[\]:']/g, " ").slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${huvud}<Relationships xmlns="${bas}package/2006/relationships"><Relationship Id="rId1" Type="${bas}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${bas}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${huvud}<styleSheet xmlns="${bas}spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ["xl/worksheets/sheet1.xml", `${huvud}<worksheet xmlns="${bas}spreadsheetml/2006/main">${bredd.length ? `<cols>${Array.from(bredd, (b, i) => `<col min="${i + 1}" max="${i + 1}" width="${b || 10}" customWidth="1"/>`).join("")}</cols>` : ""}<sheetData>${rader.map((r, i) => `<row r="${i + 1}">${r.celler.map((c, j) => cell(c, j, i + 1, r.stil)).join("")}</row>`).join("")}</sheetData></worksheet>`]
  ]);
}

// Läser rubriker och tabeller ur ett dokument och gör dem till rader
function htmlTillRader(html) {
  const sidan = new DOMParser().parseFromString(html, "text/html"), rader = [];
  sidan.querySelectorAll("br").forEach(b => b.replaceWith(" / "));
  sidan.querySelectorAll(".klubb").forEach(k => { if (k.textContent.trim()) k.textContent = ` (${k.textContent.trim()})`; });
  const text = e => e.textContent.replace(/\s+/g, " ").trim();
  // Rena tal blir tal i Excel, så att de går att räkna och sortera med
  const varde = s => /^[+-]?\d+$/.test(s) && s.length < 10 ? Number(s) : /^\d+ av \d+$/.test(s) ? Number(s.split(" ")[0]) : s;
  sidan.querySelectorAll("h1,h2,h3,p,table").forEach(e => {
    if (e.tagName !== "TABLE") { rader.push({ celler: [text(e)], stil: e.tagName === "H1" ? 2 : e.tagName === "P" ? 0 : 1 }); return; }
    e.querySelectorAll("tr").forEach(r => { const rubrik = !!r.querySelector("th"); rader.push({ celler: [...r.children].map(c => rubrik ? text(c) : varde(text(c))), stil: rubrik ? 1 : 0 }); });
    rader.push({ celler: [], stil: 0 });
  });
  return rader;
}
