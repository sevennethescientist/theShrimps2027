const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('posturePal', {
  setView: (view) => ipcRenderer.invoke('posture-pal:set-view', view),
  onViewChanged: (callback) => {
    ipcRenderer.on('posture-pal:view-changed', (_event, view) => callback(view))
  }
})
