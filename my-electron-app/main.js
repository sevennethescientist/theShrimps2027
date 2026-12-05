const { app, BrowserWindow, ipcMain, protocol, net, session, screen, Tray, Menu, nativeImage, dialog } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'shrimps',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
const BASE='shrimps://app/';
const states=new Set(['idle','loading','uncalibrated','calibrating','upright','settling','slouching','unavailable','paused']);
let dashboard,overlay,tray,quitting=false,clickThrough=false;
let snapshot={state:'idle',label:'Ready when you are',demo:false,tracking:false,reducedMotion:false};
function isLocal(url){try{const value=new URL(url);return value.protocol==='shrimps:'&&value.host==='app';}catch{return false;}}
function from(event,win){return win&&!win.isDestroyed()&&event.sender===win.webContents&&isLocal(event.senderFrame?.url||event.sender.getURL());}
function showDashboard(){if(!dashboard||dashboard.isDestroyed())return;if(dashboard.isMinimized())dashboard.restore();dashboard.show();dashboard.focus();}
function toggleCamera(){if(!snapshot.tracking)showDashboard();dashboard.webContents.send('camera:toggle');}
function showOverlay(){if(!overlay||overlay.isDestroyed())return;clickThrough=false;overlay.setIgnoreMouseEvents(false);overlay.showInactive();dashboard.webContents.send('desktop:status',{clickThrough});if(tray)tray.setContextMenu(trayMenu());}
function placeOverlay(size=240){
  const area=screen.getPrimaryDisplay().workArea;
  overlay.setBounds({x:area.x+area.width-size-44,y:area.y+area.height-size-108,width:size+24,height:size+88});
}
function lockNavigation(win){
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(event,url)=>{if(!isLocal(url))event.preventDefault();});
}
function trayMenu(){
  return Menu.buildFromTemplate([
    {label:'Open Posture Pal',click:showDashboard},
    {label:'Show pet / restore mouse controls',click:showOverlay},
    {label:'Hide pet',click:()=>overlay.hide()},
    {label:'Pause or resume camera',click:toggleCamera},
    {label:'Let clicks pass through pet',type:'checkbox',checked:clickThrough,click:item=>{clickThrough=item.checked;overlay.setIgnoreMouseEvents(clickThrough,{forward:true});dashboard.webContents.send('desktop:status',{clickThrough});}},
    {type:'separator'},
    {label:'Quit Posture Pal',click:()=>app.quit()},
  ]);
}
function registerControls(){
  ipcMain.handle('ui:dashboard',event=>{if(from(event,overlay)||from(event,dashboard))showDashboard();});
  ipcMain.handle('ui:overlay',event=>{if(from(event,overlay)||from(event,dashboard))showOverlay();});
  ipcMain.handle('ui:hide',event=>{if(from(event,overlay)||from(event,dashboard))overlay.hide();});
  ipcMain.handle('ui:quit',event=>{if(from(event,overlay)||from(event,dashboard))app.quit();});
  ipcMain.handle('ui:pause',event=>{if(from(event,overlay)||from(event,dashboard))toggleCamera();});
  ipcMain.handle('ui:size',(event,size)=>{if(from(event,dashboard)&&[200,240,300].includes(size))placeOverlay(size);});
  ipcMain.handle('ui:click-through',(event,value)=>{
    if(!from(event,dashboard)||typeof value!=='boolean')return;
    clickThrough=value;overlay.setIgnoreMouseEvents(value,{forward:true});if(tray)tray.setContextMenu(trayMenu());
  });
  ipcMain.handle('ui:snapshot',event=>{if(from(event,dashboard)||from(event,overlay))return {...snapshot,clickThrough};});
  ipcMain.on('pet:state',(event,value)=>{
    if(!from(event,dashboard)||!value||!states.has(value.state))return;
    snapshot={state:value.state,label:String(value.label||'').slice(0,90),demo:value.demo===true,tracking:value.tracking===true,reducedMotion:value.reducedMotion===true};
    overlay.webContents.send('pet:state',snapshot);
  });
}
// Explicit development flag also permits native UI tests in restricted Linux containers.
const instanceLock=process.argv.includes('--allow-multiple-instances')||app.requestSingleInstanceLock();
if(!instanceLock)app.quit();
else {
  app.on('second-instance',showDashboard);
  app.whenReady().then(async()=>{
    const root=path.resolve(__dirname,'dist');
    protocol.handle('shrimps',async request=>{
      const url=new URL(request.url);if(url.host!=='app')return new Response('Forbidden',{status:403});
      let filename;try{filename=path.resolve(root,'.'+decodeURIComponent(url.pathname));}catch{return new Response('Bad request',{status:400});}
      if(!filename.startsWith(root+path.sep))return new Response('Forbidden',{status:403});
      try{return await net.fetch(pathToFileURL(filename).href);}catch{return new Response('Not found',{status:404});}
    });
    const allowCamera=(wc,permission,details={})=>wc===dashboard?.webContents&&permission==='media'&&isLocal(details.securityOrigin||details.requestingUrl||BASE)&&details.mediaType!=='audio';
    session.defaultSession.setPermissionCheckHandler((wc,permission,origin,details)=>allowCamera(wc,permission,{...details,securityOrigin:origin}));
    session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(allowCamera(wc,permission,details)&&!details.mediaTypes?.includes('audio')));
    const prefs={preload:path.join(__dirname,'preload.js'),nodeIntegration:false,contextIsolation:true,sandbox:true};
    dashboard=new BrowserWindow({width:1100,height:900,minWidth:820,minHeight:700,title:'Posture Pal — The Shrimps',autoHideMenuBar:true,backgroundColor:'#081e2b',icon:path.join(root,'assets/optimized/icon.png'),webPreferences:{...prefs,backgroundThrottling:false}});
    overlay=new BrowserWindow({width:264,height:328,frame:false,transparent:true,alwaysOnTop:true,skipTaskbar:true,resizable:false,maximizable:false,fullscreenable:false,hasShadow:false,show:false,webPreferences:prefs});
    placeOverlay();lockNavigation(dashboard);lockNavigation(overlay);registerControls();
    overlay.webContents.on('did-finish-load',()=>overlay.webContents.send('pet:state',snapshot));
    overlay.on('close',event=>{if(!quitting){event.preventDefault();overlay.hide();}});
    dashboard.on('close',event=>{if(!quitting){if(tray){event.preventDefault();dashboard.hide();}else app.quit();}});
    await dashboard.loadURL(BASE+'dashboard.html');await overlay.loadURL(BASE+'index.html');showOverlay();
    try{tray=new Tray(nativeImage.createFromPath(path.join(root,'assets/optimized/icon.png')).resize({width:32,height:32}));tray.setToolTip('Posture Pal');tray.setContextMenu(trayMenu());tray.on('double-click',showDashboard);}catch(error){console.warn('System tray unavailable:',error.message);}
    app.on('activate',showDashboard);
  }).catch(error=>{dialog.showErrorBox('Posture Pal could not start',error.message+'\nFor source setup, run npm run setup and npm start.');app.quit();});
}
app.on('before-quit',()=>{quitting=true;});
app.on('window-all-closed',()=>app.quit());
