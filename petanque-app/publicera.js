// Bygger webbversionen och lägger den i mappen docs, som GitHub visar som webbsida.
// Kör med: npm run webb
require("./bygg.js");
const fs = require("fs"), path = require("path"), mal = path.join(__dirname, "..", "docs");
fs.rmSync(mal, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, "ut", "webb"), mal, { recursive: true });
console.log("Klart: webbversionen ligger i docs");
