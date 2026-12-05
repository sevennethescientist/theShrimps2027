const {contextBridge,ipcRenderer}=require('electron');
const listen=(channel,callback)=>{const handler=(_event,value)=>callback(value);ipcRenderer.on(channel,handler);return()=>ipcRenderer.removeListener(channel,handler);};
contextBridge.exposeInMainWorld('desktop',{
  showDashboard:()=>ipcRenderer.invoke('ui:dashboard'),
  showOverlay:()=>ipcRenderer.invoke('ui:overlay'),
  hideOverlay:()=>ipcRenderer.invoke('ui:hide'),
  quit:()=>ipcRenderer.invoke('ui:quit'),
  toggleCamera:()=>ipcRenderer.invoke('ui:pause'),
  setSize:size=>ipcRenderer.invoke('ui:size',size),
  setClickThrough:value=>ipcRenderer.invoke('ui:click-through',value),
  getSnapshot:()=>ipcRenderer.invoke('ui:snapshot'),
  publish:value=>ipcRenderer.send('pet:state',value),
  onState:callback=>listen('pet:state',callback),
  onCameraToggle:callback=>listen('camera:toggle',callback),
  onDesktopStatus:callback=>listen('desktop:status',callback),
});
