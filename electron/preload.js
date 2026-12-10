// Den enda kopplingen mellan programmet i fönstret och datorns filer.
// Sidan får bara anropa dessa sju funktioner och når inget annat på datorn.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ptApp', {
  sparaSom: (namn, json) => ipcRenderer.invoke('sparaSom', namn, json),
  oppna: () => ipcRenderer.invoke('oppna'),
  glomFil: () => ipcRenderer.send('glomFil'),
  nyttDokument: () => ipcRenderer.send('nyttDokument'),
  skriv: liggande => ipcRenderer.send('skriv', liggande),
  autospara: json => ipcRenderer.send('autospara', json),
  onMeny: svar => ipcRenderer.on('meny', (_e, val) => svar(val))
});
