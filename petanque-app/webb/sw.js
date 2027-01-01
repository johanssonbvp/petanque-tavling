// Sparar appens filer i webbläsaren, så att den fungerar utan internet.
// Versionen byts automatiskt av bygg.js när något har ändrats.
// Namnet får inte börja på "petanque-", för träningsappen på samma adress rensar sådana filer.
const PREFIX = "tavlingsapp-", LADA = PREFIX + "/*VERSION*/";
const FILER = ["./", "index.html", "manifest.webmanifest", "ikon-192.png", "ikon-512.png", "manual.pdf"];

self.addEventListener("install", e => e.waitUntil(caches.open(LADA).then(l => l.addAll(FILER.map(f => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil((async () => {
  // Ta bara bort den här appens gamla filer. Andra appar på samma adress rörs inte.
  for (const n of await caches.keys()) if (n.startsWith(PREFIX) && n !== LADA) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener("message", e => { if (e.data === "anvand") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(LADA).then(l => l.match(e.request, { ignoreSearch: true })).then(svar => svar || fetch(e.request)));
});
