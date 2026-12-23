'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// Welten von anderen Leuten bekommen nur den Weg zurück ins Startmenü.
const api = { menu: () => ipcRenderer.invoke('menu') };
if (location.protocol === 'file:') { api.host = () => ipcRenderer.invoke('host'); api.join = (address) => ipcRenderer.invoke('join', String(address)); api.ready = () => ipcRenderer.invoke('ready'); api.checkUpdate = () => ipcRenderer.invoke('update-check'); api.installUpdate = (progress) => { ipcRenderer.removeAllListeners('update-progress'); ipcRenderer.on('update-progress', (e, p) => progress(p)); return ipcRenderer.invoke('update-install'); }; }
contextBridge.exposeInMainWorld('desktop', api);
