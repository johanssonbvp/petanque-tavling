// En smal och säker väg mellan programmets sida och datorn
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("datorn", {
  sparaKopia: (namn, text) => ipcRenderer.send("spara-kopia", namn, text),
  sparaLopande: (id, namn, text) => ipcRenderer.send("spara-lopande", id, namn, text),
  visaPdf: namn => ipcRenderer.send("visa-pdf", namn),
  oppnaManual: () => ipcRenderer.send("oppna-manual"),
  vidMeny: gor => ipcRenderer.on("meny", (h, val) => gor(String(val)))
});
