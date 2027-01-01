# Petanque-app – instruktioner till Claude

Tävlingsprogram för petanque till Windows, en nyskriven efterföljare till BouleApp 3.0 (ResultIT, 2017). Version 0.9.0. I 0.9 slogs projektet ihop med det äldre Mac-programmet "Petanque Tävling" (GitHub johanssonbvp/petanque-tavling). Det här projektet är huvudversionen.
Projektet påbörjades i en vanlig Claude-chatt. Den här filen ersätter chattens historik.

## Så arbetar vi
- Allt till Pär skrivs på svenska, formellt men tydligt, med tilltalet "Ni".
- Pär är nybörjare på programmering. Förklara tekniska ord direkt på enkel svenska.
- Bekräfta uppgiften innan kod skrivs och ge gärna alternativ.
- Kommentarer i koden skrivs på svenska. Håll koden enkel.
- Kör alltid `npm test` efter en ändring i `kalla/`.
- Riktiga deltagarlistor och licensfiler innehåller personuppgifter. De får aldrig ligga i programmet, manualen, testerna eller Git. Mappen `privat/` ignoreras av Git. Testfilerna i `test/` är påhittade.

## Beslut
- Programmet ska installeras på datorn med en .exe-fil (beslut 1 jan 2027), inte vara en HTML-fil. HTML-filen är bara ett mellansteg.
- Programmet ska vara igenkännbart för BouleApp-användare men inte kopiera designen. Ingen kod eller bild från BouleApp får användas.
- Appen kan bli publik. ResultIT är inte kontaktat ännu. Dymo-utskrift och högerklicksmenyer görs inte.
- En webbversion finns som komplement och för att testa nya funktioner (beslut 1 jan 2027). Den byggs av samma kod, har ingen server och sparar bara i webbläsaren. Windowsprogrammet är huvudversionen på tävlingsdagen.
- Programmet får inte ansluta till internet. All nätverkstrafik spärras i `program/main.js`.
- Seedning till slutspel är strikt som standard, friare som val. Lag 1 och 2 hamnar alltid i olika halvor.
- Användaren väljer gruppstorlek, antal slutspel (1–8) och antal lag i varje.
- Seedning sker efter lagets sammanlagda ranking.
- Spelarbyte görs med licensfilen. Efter tävlingsstart tillåts det med påminnelse om domaren. En spelare som är med i ett annat lag spärras.
- Ångra arbetar per tävling. Alla ändringar går genom `andra()`, och resultat genom `sparaResultat()` så att båda poängen blir ett enda steg.
- Ett resultat där inget lag har 13 ska godkännas, om inte tävlingen spelas på tid (`tidsspel`).
- Säkerhetskopior som filer: en fil per tävling med senaste läget, plus kopior vid lottning och vart tionde resultat.
- Lag som utgår: ospelade matcher blir walkover 13–7 (`raknaWalkover`, körs efter varje ändring). Spelade resultat stryks (`struket`) eller räknas kvar, användaren väljer. Förvalt är stryk i Swiss och gruppspel, räkna kvar i Monrad. Kontrollera gärna regeln med en domare.
- Direktutslagning: ett lag som stod över i omgång 1 går till B om det förlorar sin första match i A. Pekaren `S:id`. Äldre tävlingar har `F:id`, som ska fortsätta fungera.
- `antalBanor` 0 = alla matcher får en egen bana. Annars delas lediga banor ut av `delaLedigaBanor`.
- MXD = lag med spelare från olika klubbar. De lottas fritt.

## Regler i programmet
- **Monrad:** vinster, poängskillnad, placering efter föregående omgång, inbördes möte, lott. Inga ommöten; omlottade möten i sista omgången är ett val.
- **Schweizer-Buchholz:** vinster, BHN, fBHN, poängskillnad, inbördes möte, lott. Vakant ger 13–7. Buchholz vid vakant är valbart per tävling (inget eller lägsta).
- **Grupper:** vinster, poängskillnad, inbördes möten, lott. Mellan grupper: andel vinster, sedan poängskillnad per match.
- Övriga former: pool, cirkel, Mayo och direkt utslagning, samt slutspel med frilotter och valfri bronsmatch.
- Reglerna är hämtade ur sammanfattningar och bör granskas av en domare.

## Filer
- `kalla/` – källkoden. Ändra bara här.
  - `logik.js` lottning och ställning, `slutspel.js`, `pooler.js`, `excel.js`, `byte.js` spelarbyte, `tavlingsdag.js` klocka, snabbinmatning, avprickning, kopiering och kontroll av 13 poäng, `app.js` skärmar och dokument, `stil.css`, `mall.html`
  - `blossom.js` – färdig hjälpfunktion (edmonds-blossom, Matt Krick, MIT) som hittar bästa parningen. Licenstexten måste följa med.
- `bygg.js` – sätter ihop `kalla/` till `ut/Petanque-app.html` och `program/index.html`. Ändra aldrig de två filerna för hand.
- `webb/` – det som bara webbversionen behöver: `webb.js`, `sw.js` (gör att appen fungerar utan internet), ikoner och manifest. `bygg.js` skapar den färdiga mappen `ut/webb`, som laddas upp.
- `program/` – Windows-skalet (Electron) och `manual.pdf` som öppnas från menyn Hjälp.
- `manual/` – `manual.py` gör manualen. `bilder.py` och därefter `bild2.py` gör skärmbilderna och skriver om de påhittade testfilerna.
- `test/` – tester. `test*.js` provar reglerna, `ui*.py` skärmarna, `prov*.js` det färdiga programmet.

## Kommandon
- `npm run bygg` – skapar `ut/Petanque-app.html` och `ut/webb`
- `npm run webb` – bygger webbversionen och lägger den i `../docs`, som GitHub Pages visar
- `python3 test/webb.py` – provar webbversionen på en lokal webbadress
- `npm install` – hämtar verktygen (en gång)
- `npm test` – bygger och provar reglerna
- `npm run starta` – startar programmet i ett fönster
- `npm run exe` – skapar `ut/windows/Petanque-app installation.exe` (via `bygg-windows.js`)
- `python3 test/ui3.py` (även ui4, ui5, ui7, ui8, ui9) – kräver `pip install playwright` och `playwright install chromium`. Raden `FEL []` betyder inga fel.
- `python3 manual/manual.py` – gör `ut/Petanque-app manual.pdf` (kräver även `pdftotext`). Kopiera den sedan till `program/manual.pdf`.

## Filformat från SBF Online
Teckentabell Windows-1252, semikolon mellan fälten.
- Anmälan: `förnamn;efternamn;licens;klubb` per spelare, sedan `;;telefon`
- Ranking: `förnamn;efternamn;licens;klubb;poäng`
- Licenser: `licens;klubb;förnamn;efternamn;H/D;ålder` (kön och ålder sparas inte)
- Resultatfil: första raden är antal lag, sedan `plac:nr: Namn, licens, klubb;idx_licens*FNförnamn*SNefternamn`, radslut CRLF

Sparat i programmet (localStorage): `petanque-app-v1` samt samma namn med tilläggen `-kopior`, `-spelare`, `-licensfil`, `-vy` och `-klocka`. Byt inte namn på dem, då försvinner användarnas tävlingar.

## Inte provat ännu
- Version 0.6 har startats i Windows 11 och kändes snabb. Installationsprogrammet är inte provat i Windows. Det är osignerat, så Windows kan visa en varning.
- Uppladdning av resultatfilen till SBF Online.
- Webbversionen i Safari på Mac, iPhone och iPad.

## Öppna frågor till Pär
1. Ska spelarbyten synas i Tävlingsrapporten? A) Ja, en rad med vem och när (rekommenderas). B) Nej.
2. E-postadress för frågor om appen. Fylls i som `KONTAKT` i både `kalla/app.js` och `manual/manual.py`.
